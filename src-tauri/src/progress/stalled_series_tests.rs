//! `list_stalled_series_impl` backs the Today Hub's stalled-series nudge: the
//! series a profile is watching whose last regular episode was watched at or
//! before a cutoff, most recently stalled first.

use sqlx::SqlitePool;

use super::queries::list_stalled_series_impl;
use crate::test_support::migrated_pool;

const CUTOFF: &str = "2026-05-01T00:00:00.000Z";

async fn series(
    pool: &SqlitePool,
    profile: &str,
    id: i64,
    status: &str,
    started_at: Option<&str>,
    updated_at: &str,
) {
    sqlx::query(
        "INSERT INTO library_items (uuid, profile_id, media_id, media_type, title, status, started_at, created_at, updated_at)
         VALUES ($1, $2, $3, 'series', $4, $5, $6, $7, $7)",
    )
    .bind(format!("{profile}-series-{id}"))
    .bind(profile)
    .bind(id)
    .bind(format!("Show {id}"))
    .bind(status)
    .bind(started_at)
    .bind(updated_at)
    .execute(pool)
    .await
    .unwrap();
}

async fn watched(
    pool: &SqlitePool,
    profile: &str,
    series_id: i64,
    episode_id: i64,
    season: i64,
    watched: bool,
    watched_at: Option<&str>,
) {
    sqlx::query(
        "INSERT INTO episode_progress (uuid, profile_id, series_id, episode_id, season_number, episode_number, watched, watched_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $7, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
    )
    .bind(format!("{profile}-{series_id}-{episode_id}"))
    .bind(profile)
    .bind(series_id)
    .bind(episode_id)
    .bind(season)
    .bind(watched)
    .bind(watched_at)
    .execute(pool)
    .await
    .unwrap();
}

async fn stalled(pool: &SqlitePool, profile: &str, limit: i64) -> Vec<(i64, Option<String>)> {
    list_stalled_series_impl(pool, profile, CUTOFF, limit)
        .await
        .unwrap()
        .into_iter()
        .map(|entry| (entry.item.media_id, entry.last_watched_at))
        .collect()
}

#[tokio::test]
async fn a_series_whose_last_episode_is_before_the_cutoff_is_stalled_and_reports_when() {
    let pool = migrated_pool().await;
    series(
        &pool,
        "default",
        1,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        11,
        1,
        true,
        Some("2026-03-10T20:30:00.000Z"),
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        12,
        1,
        true,
        Some("2026-03-12T21:45:10.250Z"),
    )
    .await;

    // The latest of the episodes, in canonical form.
    assert_eq!(
        stalled(&pool, "default", 10).await,
        vec![(1, Some("2026-03-12T21:45:10.250Z".to_string()))]
    );
}

#[tokio::test]
async fn the_cutoff_is_inclusive_to_the_millisecond() {
    let pool = migrated_pool().await;
    series(
        &pool,
        "default",
        1,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    series(
        &pool,
        "default",
        2,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    series(
        &pool,
        "default",
        3,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        11,
        1,
        true,
        Some("2026-05-01T00:00:00.000Z"),
    )
    .await; // at the cutoff
    watched(
        &pool,
        "default",
        2,
        21,
        1,
        true,
        Some("2026-05-01T00:00:00.001Z"),
    )
    .await; // 1 ms after
    watched(
        &pool,
        "default",
        3,
        31,
        1,
        true,
        Some("2026-04-30T23:59:59.999Z"),
    )
    .await; // 1 ms before

    let ids: Vec<i64> = stalled(&pool, "default", 10)
        .await
        .into_iter()
        .map(|(id, _)| id)
        .collect();
    assert_eq!(ids, vec![1, 3]);
}

#[tokio::test]
async fn a_recent_episode_keeps_the_series_out_even_when_older_ones_exist() {
    let pool = migrated_pool().await;
    series(
        &pool,
        "default",
        1,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        11,
        1,
        true,
        Some("2026-01-05T00:00:00.000Z"),
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        12,
        1,
        true,
        Some("2026-06-01T00:00:00.000Z"),
    )
    .await;

    assert!(stalled(&pool, "default", 10).await.is_empty());
}

#[tokio::test]
async fn specials_and_unwatched_rows_do_not_count_as_watching() {
    let pool = migrated_pool().await;
    series(
        &pool,
        "default",
        1,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        11,
        1,
        true,
        Some("2026-03-01T00:00:00.000Z"),
    )
    .await;
    // A recent special and a recent unwatched row: neither is a watched regular episode.
    watched(
        &pool,
        "default",
        1,
        10,
        0,
        true,
        Some("2026-06-01T00:00:00.000Z"),
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        12,
        1,
        false,
        Some("2026-06-02T00:00:00.000Z"),
    )
    .await;

    assert_eq!(
        stalled(&pool, "default", 10).await,
        vec![(1, Some("2026-03-01T00:00:00.000Z".to_string()))]
    );
}

#[tokio::test]
async fn a_series_with_nothing_watched_idles_from_when_it_was_started_then_last_touched() {
    let pool = migrated_pool().await;
    // Started long ago, touched recently: idle since it was started.
    series(
        &pool,
        "default",
        1,
        "watching",
        Some("2026-02-01T00:00:00.000Z"),
        "2026-06-01T00:00:00.000Z",
    )
    .await;
    // Never started: idle since it was last touched.
    series(
        &pool,
        "default",
        2,
        "watching",
        None,
        "2026-03-01T00:00:00.000Z",
    )
    .await;
    // Started recently: not stalled yet.
    series(
        &pool,
        "default",
        3,
        "watching",
        Some("2026-06-01T00:00:00.000Z"),
        "2026-06-01T00:00:00.000Z",
    )
    .await;

    // No episode was watched, so there is no watch time to report.
    assert_eq!(
        stalled(&pool, "default", 10).await,
        vec![(2, None), (1, None)]
    );
}

#[tokio::test]
async fn only_series_being_watched_in_the_active_profile_count() {
    let pool = migrated_pool().await;
    sqlx::query("INSERT INTO profiles (uuid, name, created_at, updated_at) VALUES ('other', 'Other', 't', 't')")
        .execute(&pool)
        .await
        .unwrap();
    let old = "2026-01-01T00:00:00.000Z";
    for (id, status) in [
        (1, "watching"),
        (2, "planned"),
        (3, "paused"),
        (4, "dropped"),
        (5, "completed"),
    ] {
        series(&pool, "default", id, status, Some(old), old).await;
    }
    series(&pool, "other", 6, "watching", Some(old), old).await;
    // A movie, however old, is never a stalled series.
    sqlx::query(
        "INSERT INTO library_items (uuid, profile_id, media_id, media_type, title, status, created_at, updated_at)
         VALUES ('movie-7', 'default', 7, 'movie', 'Movie', 'watching', $1, $1)",
    )
    .bind(old)
    .execute(&pool)
    .await
    .unwrap();

    let ids: Vec<i64> = stalled(&pool, "default", 10)
        .await
        .into_iter()
        .map(|(id, _)| id)
        .collect();
    assert_eq!(ids, vec![1]);
    let other: Vec<i64> = stalled(&pool, "other", 10)
        .await
        .into_iter()
        .map(|(id, _)| id)
        .collect();
    assert_eq!(other, vec![6]);
}

#[tokio::test]
async fn another_profile_watching_the_series_does_not_unstall_it() {
    let pool = migrated_pool().await;
    sqlx::query("INSERT INTO profiles (uuid, name, created_at, updated_at) VALUES ('other', 'Other', 't', 't')")
        .execute(&pool)
        .await
        .unwrap();
    series(
        &pool,
        "default",
        1,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    watched(
        &pool,
        "default",
        1,
        11,
        1,
        true,
        Some("2026-03-01T00:00:00.000Z"),
    )
    .await;
    // The same show, watched yesterday by someone else.
    watched(
        &pool,
        "other",
        1,
        11,
        1,
        true,
        Some("2026-06-10T00:00:00.000Z"),
    )
    .await;

    assert_eq!(
        stalled(&pool, "default", 10).await,
        vec![(1, Some("2026-03-01T00:00:00.000Z".to_string()))]
    );
}

#[tokio::test]
async fn the_most_recently_stalled_series_come_first_and_the_limit_cuts_the_rest() {
    let pool = migrated_pool().await;
    for (id, last) in [
        (1, "2026-02-01T00:00:00.000Z"),
        (2, "2026-04-20T00:00:00.000Z"),
        (3, "2026-03-15T00:00:00.000Z"),
    ] {
        series(
            &pool,
            "default",
            id,
            "watching",
            None,
            "2026-01-01T00:00:00.000Z",
        )
        .await;
        watched(&pool, "default", id, id * 10, 1, true, Some(last)).await;
    }

    let ids = |entries: Vec<(i64, Option<String>)>| {
        entries.into_iter().map(|(id, _)| id).collect::<Vec<_>>()
    };
    assert_eq!(ids(stalled(&pool, "default", 10).await), vec![2, 3, 1]);
    assert_eq!(ids(stalled(&pool, "default", 2).await), vec![2, 3]);
    // A non-positive limit is clamped to one row, never "no limit" and never an error.
    assert_eq!(ids(stalled(&pool, "default", 0).await), vec![2]);
    assert_eq!(ids(stalled(&pool, "default", -5).await), vec![2]);
}

#[tokio::test]
async fn an_instant_written_with_an_offset_is_placed_correctly() {
    let pool = migrated_pool().await;
    series(
        &pool,
        "default",
        1,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    series(
        &pool,
        "default",
        2,
        "watching",
        None,
        "2026-01-01T00:00:00.000Z",
    )
    .await;
    // 2026-05-01T01:00:00+02:00 is 2026-04-30T23:00:00Z: before the cutoff.
    watched(
        &pool,
        "default",
        1,
        11,
        1,
        true,
        Some("2026-05-01T01:00:00+02:00"),
    )
    .await;
    // 2026-04-30T23:00:00-02:00 is 2026-05-01T01:00:00Z: after it.
    watched(
        &pool,
        "default",
        2,
        21,
        1,
        true,
        Some("2026-04-30T23:00:00-02:00"),
    )
    .await;

    assert_eq!(
        stalled(&pool, "default", 10).await,
        vec![(1, Some("2026-04-30T23:00:00.000Z".to_string()))]
    );
}

#[tokio::test]
async fn the_row_carries_the_whole_library_item() {
    let pool = migrated_pool().await;
    series(
        &pool,
        "default",
        1,
        "watching",
        Some("2026-02-01T00:00:00.000Z"),
        "2026-02-02T00:00:00.000Z",
    )
    .await;

    let entries = list_stalled_series_impl(&pool, "default", CUTOFF, 10)
        .await
        .unwrap();
    let item = &entries[0].item;
    assert_eq!(item.title, "Show 1");
    assert_eq!(item.status.as_db_str(), "watching");
    assert_eq!(item.started_at.as_deref(), Some("2026-02-01T00:00:00.000Z"));
}
