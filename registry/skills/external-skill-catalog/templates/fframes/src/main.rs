//! The command line of the film. Run it through `scripts/fframes.mjs`; `--help` after
//! `run ... --` lists the commands (render, frame, strip, inspect, timeline, ...).
use fframes::cli::clap; // the derive below expands to `clap::...`
use fframes::{EncoderOptions, RenderOptions, StaticMediaProvider, YuvMatrix, cli};
use film::{FilmMedia, FilmVideo, SQUARE, TALL, Vars, WIDE, size_of};
use fframes_skia_renderer::{
    SkiaFFramesRenderer, SkiaPipelineConcurrencyPolicy, SkiaPipelineConfig, vulkan::SkiaVulkanCtx,
};
use std::process::ExitCode;

/// Flags of this film next to the standard ones of `fframes::cli`.
#[derive(Debug, clap::Args)]
struct VideoArgs {
    /// JSON file with the words, the accent colour and the picture format.
    #[arg(long, global = true)]
    vars: Option<std::path::PathBuf>,
}

fn main() -> ExitCode {
    let args = cli::parse::<VideoArgs>();
    let media = FilmMedia::prepare().expect("media");
    let vars = match args.app.vars.as_deref().map(Vars::read).transpose() {
        Ok(vars) => vars.unwrap_or_default(),
        Err(error) => {
            eprintln!("{error}");
            return ExitCode::FAILURE;
        }
    };
    // The size of a video is part of its type, so each format gets its own copy of `run`.
    match size_of(&vars.format) {
        Some(WIDE) => run::<{ WIDE.0 }, { WIDE.1 }>(args, &media, vars),
        Some(TALL) => run::<{ TALL.0 }, { TALL.1 }>(args, &media, vars),
        Some(SQUARE) => run::<{ SQUARE.0 }, { SQUARE.1 }>(args, &media, vars),
        _ => {
            eprintln!("No picture size for format {}", vars.format);
            ExitCode::FAILURE
        }
    }
}

fn run<const W: usize, const H: usize>(args: cli::Cli<VideoArgs>, media: &FilmMedia, vars: Vars) -> ExitCode {
    let video = FilmVideo::<W, H>::new(media, vars);
    let gpu = SkiaVulkanCtx::new(W, H).expect("GPU context (a Vulkan driver is needed)");

    cli::new(
        &video,
        RenderOptions {
            media: Some(media),
            video_encoder_options: EncoderOptions {
                preferred_encoder: Some("libx264"),
                codec_params: Some(&[("crf", "16"), ("preset", "faster")]),
                // The default is BT.601, which HD players show with shifted colours.
                color_matrix: YuvMatrix::Bt709,
                ..Default::default()
            },
            ..Default::default()
        },
    )
    .args(args)
    // Frame previews (frame, strip) render with the same Skia backend as the film.
    .backend(
        SkiaFFramesRenderer::new_vulkan(
            &gpu,
            SkiaPipelineConfig {
                concurrency_policy: SkiaPipelineConcurrencyPolicy::MaxPerformance,
                ..Default::default()
            },
        )
        .expect("skia renderer"),
    )
    .run()
}
