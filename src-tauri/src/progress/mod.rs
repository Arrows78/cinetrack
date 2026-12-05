#[cfg(test)]
mod atomicity_tests;
mod commands;
mod domain;
mod event_order;
mod models;
mod queries;
mod repository;
#[cfg(test)]
mod rewatch_tests;
mod service;
#[cfg(test)]
mod stalled_series_tests;

pub use commands::{
    get_episode_progress, get_episode_progress_batch, is_movie_seen, list_seen_movie_ids,
    list_stalled_series, list_tracked_series, refresh_tracked_series_status,
    refresh_tracked_series_statuses, rewatch_movie, set_episode_rating, toggle_episodes_watched,
    toggle_movie_seen,
};
pub(crate) use domain::{known_runtime, regular_episodes_watched};
pub(crate) use event_order::align_event_order_with_progress;
pub(crate) use models::{EpisodeInput, EpisodeProgress, SeriesInput, TrackedSeriesItem};

// The TV Time importer intentionally reuses the exact same transactional
// episode upsert/rollup implementation without exposing it over Tauri.
pub(crate) use repository::apply_episodes_outcome_impl;
// Other domains' tests seed progress through the log-free wrapper.
#[cfg(test)]
pub(crate) use repository::apply_episodes_impl;
