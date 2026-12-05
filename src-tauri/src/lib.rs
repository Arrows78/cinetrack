mod availability;
mod backup;
mod commands;
mod database;
mod diagnostics;
mod error;
mod history;
mod integrations;
mod library;
mod lists;
mod models;
mod preferences;
mod profiles;
mod progress;
mod recommendations;
mod stats;
mod sync;
#[cfg(test)]
mod test_support;
// tray::build uses tauri::tray/tauri::menu, which only exist on desktop —
// the module itself must be gated, not just its (already-gated) call site:
// Rust compiles every `mod`-included file regardless of whether anything
// inside it is called, so an ungated `mod tray;` still fails to compile
// on iOS/Android even though tray::build() is only ever invoked inside a
// `#[cfg(desktop)]` block in run().
#[cfg(desktop)]
mod auth;
#[cfg(desktop)]
mod tray;

use tauri::{Emitter, Manager};

use diagnostics::export_diagnostics_summary;

use commands::{
    PreferencesCache, TmdbToken, add_custom_list_item, add_planned_library_item,
    check_data_integrity, clear_profile_pin, create_custom_list, create_profile, create_smart_list,
    export_backup_data, find_profile_by_supabase_user_id, get_availability_alert,
    get_availability_snapshot, get_boot_recovery, get_episode_progress, get_library_item,
    get_preferences, get_stats_overview, has_library_item, import_backup_data, import_movie_seen,
    import_series_progress, is_movie_seen, link_profile_to_supabase_user, list_availability_alerts,
    list_availability_snapshots, list_backup_directory, list_custom_list_items, list_custom_lists,
    list_history, list_library, list_library_page, list_on_this_day_events, list_profiles,
    list_recent_viewing_events, list_smart_lists, list_stalled_series, list_tracked_series,
    list_viewing_events_for_media, list_viewing_events_for_year, list_yearly_activity,
    read_backup_from_path, refresh_preferences, refresh_tracked_series_status,
    remove_availability_alert, remove_backup_file, remove_custom_list, remove_custom_list_item,
    remove_library_item, remove_planned_library_item, remove_profile, remove_saved_filter,
    remove_smart_list, reset_library_status_to_auto, resolve_profile_for_supabase_user,
    rewatch_movie, save_availability_snapshot, save_library_item, set_active_profile,
    set_availability_alert, set_episode_rating, set_profile_pin, set_tmdb_token, set_tray_language,
    tmdb_request, toggle_episodes_watched, toggle_movie_seen, undo_tvtime_import_library,
    update_preference, update_profile, update_smart_list, updater_is_configured,
    verify_profile_pin, write_backup_to_path,
};
use commands::{
    ack_sync_mutations, apply_remote_sync_changes, get_sync_cursor, get_sync_device_id,
    get_sync_status, list_sync_conflicts, list_sync_outbox, mark_sync_completed, prepare_sync,
    rebase_sync_conflicts,
};
use commands::{create_saved_filter, list_saved_filters, rename_saved_filter};
use commands::{dismiss_recommendation, list_dismissed_recommendations, undismiss_recommendation};
use commands::{
    get_activity_stats, get_library_extras, get_monthly_recap, get_rating_distribution,
    get_rewatch_stats, get_watch_forecast, get_watch_milestones, get_year_favourite_genre,
};
use commands::{
    get_best_recommendation_seed, get_library_items_by_keys, get_library_status_counts,
    get_random_library_item, list_completed_library_candidates, list_library_distinct_tags,
    list_library_ids_matching_filters, list_library_media_keys, list_planned_library_candidates,
    list_stale_planned_library_items, refresh_library_catalog_metadata,
};
use commands::{
    get_episode_progress_batch, list_all_custom_list_items, list_library_keys_among,
    list_seen_movie_ids, refresh_tracked_series_statuses,
};

// Last-resort safety net: `Builder::run` returns a clean `Result` (setup
// failures — see the `.setup()` closure below — surface here rather than
// panicking inside Tauri itself), but this runs before any window or
// webview exists, so there is nothing on screen to show an error in. A
// native OS dialog is the only way the user ever sees this instead of the
// app just silently failing to open. Desktop only: rfd has no mobile
// backend (mobile keeps the old panic on this specific failure path).
/// The text of the native "could not start" dialog. There is no preference to
/// read at that point (the database may be the very thing that failed), so it
/// follows the system language: French for a French system, English otherwise.
#[cfg(desktop)]
fn startup_error_description(locale: Option<&str>, error: &str) -> String {
    if locale.is_some_and(|locale| locale.to_ascii_lowercase().starts_with("fr")) {
        format!(
            "CineTrack n'a pas pu démarrer : {error}\n\n\
             Vos données ne sont pas perdues. Si une sauvegarde automatique existe, \
             vous pourrez la restaurer une fois le problème résolu.",
        )
    } else {
        format!(
            "CineTrack could not start: {error}\n\n\
             Your data is not lost. If an automatic backup exists, \
             you will be able to restore it once the problem is fixed.",
        )
    }
}

#[cfg(desktop)]
fn show_startup_error_dialog(error: &tauri::Error) {
    rfd::MessageDialog::new()
        .set_title("CineTrack")
        .set_description(startup_error_description(
            tauri_plugin_os::locale().as_deref(),
            &error.to_string(),
        ))
        .set_level(rfd::MessageLevel::Error)
        .set_buttons(rfd::MessageButtons::Ok)
        .show();
}

#[cfg(all(test, desktop))]
mod startup_dialog_tests {
    use super::startup_error_description;

    #[test]
    fn a_french_system_gets_the_french_dialog() {
        for locale in ["fr-FR", "fr", "FR-ca"] {
            assert!(
                startup_error_description(Some(locale), "boom")
                    .contains("n'a pas pu démarrer : boom")
            );
        }
    }

    #[test]
    fn any_other_system_gets_the_english_dialog() {
        for locale in [Some("en-US"), Some("de-DE"), None] {
            assert!(startup_error_description(locale, "boom").contains("could not start: boom"));
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }

            if let Some(url) = argv
                .iter()
                .find(|argument| argument.starts_with("cinetrack://"))
            {
                let _ = app.emit("cinetrack:deep-link", url);
            }
        }));
    }

    #[cfg(mobile)]
    {
        builder = builder
            .plugin(tauri_plugin_sharekit::init())
            .plugin(tauri_plugin_haptics::init());
    }

    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            tmdb_request,
            set_tmdb_token,
            get_boot_recovery,
            updater_is_configured,
            set_tray_language,
            get_preferences,
            update_preference,
            set_active_profile,
            refresh_preferences,
            list_history,
            list_library,
            list_library_page,
            get_library_item,
            has_library_item,
            list_library_keys_among,
            save_library_item,
            remove_library_item,
            remove_planned_library_item,
            reset_library_status_to_auto,
            add_planned_library_item,
            list_library_media_keys,
            get_random_library_item,
            get_library_items_by_keys,
            get_library_status_counts,
            list_planned_library_candidates,
            list_stale_planned_library_items,
            list_completed_library_candidates,
            get_best_recommendation_seed,
            list_library_ids_matching_filters,
            list_library_distinct_tags,
            refresh_library_catalog_metadata,
            is_movie_seen,
            list_seen_movie_ids,
            toggle_movie_seen,
            rewatch_movie,
            get_episode_progress,
            get_episode_progress_batch,
            toggle_episodes_watched,
            list_tracked_series,
            list_stalled_series,
            refresh_tracked_series_status,
            refresh_tracked_series_statuses,
            set_episode_rating,
            list_dismissed_recommendations,
            dismiss_recommendation,
            undismiss_recommendation,
            list_recent_viewing_events,
            list_viewing_events_for_year,
            list_viewing_events_for_media,
            list_yearly_activity,
            list_on_this_day_events,
            get_stats_overview,
            get_monthly_recap,
            get_rewatch_stats,
            get_rating_distribution,
            get_watch_milestones,
            get_year_favourite_genre,
            get_activity_stats,
            get_library_extras,
            get_watch_forecast,
            list_availability_alerts,
            get_availability_alert,
            set_availability_alert,
            remove_availability_alert,
            get_availability_snapshot,
            save_availability_snapshot,
            list_profiles,
            create_profile,
            find_profile_by_supabase_user_id,
            link_profile_to_supabase_user,
            resolve_profile_for_supabase_user,
            update_profile,
            remove_profile,
            set_profile_pin,
            clear_profile_pin,
            verify_profile_pin,
            list_custom_lists,
            create_custom_list,
            remove_custom_list,
            list_custom_list_items,
            list_all_custom_list_items,
            add_custom_list_item,
            remove_custom_list_item,
            list_smart_lists,
            create_smart_list,
            update_smart_list,
            remove_smart_list,
            list_availability_snapshots,
            list_saved_filters,
            create_saved_filter,
            rename_saved_filter,
            remove_saved_filter,
            import_series_progress,
            import_movie_seen,
            undo_tvtime_import_library,
            export_backup_data,
            import_backup_data,
            check_data_integrity,
            write_backup_to_path,
            read_backup_from_path,
            list_backup_directory,
            remove_backup_file,
            export_diagnostics_summary,
            get_sync_device_id,
            prepare_sync,
            get_sync_status,
            get_sync_cursor,
            mark_sync_completed,
            list_sync_outbox,
            list_sync_conflicts,
            ack_sync_mutations,
            rebase_sync_conflicts,
            apply_remote_sync_changes,
        ])
        .setup(|app| {
            // Same BaseDirectory.AppData root src/shared/lib/logger.ts
            // writes under (see diagnostics.rs) — set before any command
            // can possibly run, so every command's own timing log line
            // lands in the same file from the very first invocation.
            if let Ok(app_data_dir) = app.path().app_data_dir() {
                diagnostics::init(app_data_dir);
            }

            // The one SQLite pool the whole command layer shares; the
            // frontend never opens the file itself.
            let handle = app.handle().clone();
            let (pool, boot_recovery) =
                tauri::async_runtime::block_on(async move { database::init_pool(&handle).await })
                    .map_err(|error| Box::new(error) as Box<dyn std::error::Error>)?;
            app.manage(pool);
            app.manage(boot_recovery);
            app.manage(PreferencesCache::default());
            app.manage(TmdbToken::default());

            let salt_path = app.path().app_local_data_dir()?.join("stronghold-salt.txt");

            app.handle()
                .plugin(tauri_plugin_stronghold::Builder::with_argon2(&salt_path).build())?;

            #[cfg(desktop)]
            {
                use tauri_plugin_autostart::MacosLauncher;

                app.handle().plugin(tauri_plugin_autostart::init(
                    MacosLauncher::LaunchAgent,
                    None,
                ))?;

                app.handle()
                    .plugin(tauri_plugin_global_shortcut::Builder::new().build())?;

                if commands::has_updater_config(app.config().plugins.0.get("updater")) {
                    app.handle()
                        .plugin(tauri_plugin_updater::Builder::new().build())?;
                }

                let language = tauri::async_runtime::block_on(preferences::stored_language(
                    &app.state::<sqlx::SqlitePool>(),
                    &app.state::<PreferencesCache>(),
                ));
                tray::build(app.handle(), language)?;
                auth::start_oauth_callback_server(app.handle().clone());
            }

            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                app.deep_link().register_all()?;
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .unwrap_or_else(|error| {
            #[cfg(desktop)]
            {
                show_startup_error_dialog(&error);
                std::process::exit(1);
            }

            #[cfg(mobile)]
            panic!("error while running tauri application: {error}");
        })
        .run(|app_handle, event| {
            // macOS/iOS deliver custom-scheme opens as Apple Events
            // (`RunEvent::Opened`), not argv. The deep-link plugin emits
            // `deep-link://new-url` for that; we also emit the same URL on
            // `cinetrack:deep-link` so the login screen can finish OAuth
            // even if the plugin event name is blocked in the webview.
            match event {
                #[cfg(any(target_os = "macos", target_os = "ios"))]
                tauri::RunEvent::Opened { urls } => {
                    for url in urls {
                        let _ = app_handle.emit("cinetrack:deep-link", url.to_string());
                    }
                }
                _ => {
                    let _ = app_handle;
                }
            }
        });
}
