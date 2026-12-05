#[cfg(test)]
mod batch_tests;
mod boot;
mod tray_language;
mod updater;

pub use crate::availability::{
    get_availability_alert, get_availability_snapshot, list_availability_alerts,
    list_availability_snapshots, remove_availability_alert, save_availability_snapshot,
    set_availability_alert,
};
pub use crate::backup::{
    check_data_integrity, export_backup_data, import_backup_data, list_backup_directory,
    read_backup_from_path, remove_backup_file, write_backup_to_path,
};
pub use crate::history::list_history;
pub use crate::integrations::{
    TmdbToken, import_movie_seen, import_series_progress, set_tmdb_token, tmdb_request,
    undo_tvtime_import_library,
};
pub use crate::library::{
    add_planned_library_item, get_best_recommendation_seed, get_library_item,
    get_library_items_by_keys, get_library_status_counts, get_random_library_item,
    has_library_item, list_completed_library_candidates, list_library, list_library_distinct_tags,
    list_library_ids_matching_filters, list_library_keys_among, list_library_media_keys,
    list_library_page, list_planned_library_candidates, list_stale_planned_library_items,
    refresh_library_catalog_metadata, remove_library_item, remove_planned_library_item,
    reset_library_status_to_auto, save_library_item,
};
pub use crate::lists::{
    add_custom_list_item, create_custom_list, create_saved_filter, create_smart_list,
    list_all_custom_list_items, list_custom_list_items, list_custom_lists, list_saved_filters,
    list_smart_lists, remove_custom_list, remove_custom_list_item, remove_saved_filter,
    remove_smart_list, rename_saved_filter, update_smart_list,
};
pub use crate::preferences::{
    PreferencesCache, get_preferences, refresh_preferences, set_active_profile, update_preference,
};
pub use crate::profiles::{
    clear_profile_pin, create_profile, find_profile_by_supabase_user_id,
    link_profile_to_supabase_user, list_profiles, remove_profile,
    resolve_profile_for_supabase_user, set_profile_pin, update_profile, verify_profile_pin,
};
pub use crate::progress::{
    get_episode_progress, get_episode_progress_batch, is_movie_seen, list_seen_movie_ids,
    list_stalled_series, list_tracked_series, refresh_tracked_series_status,
    refresh_tracked_series_statuses, rewatch_movie, set_episode_rating, toggle_episodes_watched,
    toggle_movie_seen,
};
pub use crate::recommendations::{
    dismiss_recommendation, list_dismissed_recommendations, undismiss_recommendation,
};
pub use crate::stats::{
    get_activity_stats, get_library_extras, get_monthly_recap, get_rating_distribution,
    get_rewatch_stats, get_stats_overview, get_watch_forecast, get_watch_milestones,
    get_year_favourite_genre, list_on_this_day_events, list_recent_viewing_events,
    list_viewing_events_for_media, list_viewing_events_for_year, list_yearly_activity,
};
pub use crate::sync::{
    ack_sync_mutations, apply_remote_sync_changes, get_sync_cursor, get_sync_device_id,
    get_sync_status, list_sync_conflicts, list_sync_outbox, mark_sync_completed, prepare_sync,
    rebase_sync_conflicts,
};
pub use boot::get_boot_recovery;
pub use tray_language::set_tray_language;
// has_updater_config is only ever called from lib.rs's #[cfg(desktop)] plugin
// setup — re-exporting it unconditionally makes it an unused import on
// mobile builds (iOS), where that whole block is compiled out.
#[cfg(desktop)]
pub use updater::has_updater_config;
pub use updater::updater_is_configured;
