//! A starter film: a title, a subtitle and one moving shape, 6 seconds, in three picture
//! formats from one build.
//!
//! `render_frame` returns an SVG tree for every frame; `svgr!` is SVG with `{rust
//! expressions}` in attributes and text.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, FontQuery, Frame, MediaProvider, Svgr, Video,
    animation::Easing, include_media_dir,
};
use std::path::Path;

// Every file of `media/` is built into the program.
include_media_dir!(pub struct FilmMedia, "media");

// Change the picture sizes here (width, height). The frame rate is FPS below.
pub const WIDE: (usize, usize) = (1920, 1080);
pub const TALL: (usize, usize) = (1080, 1920);
pub const SQUARE: (usize, usize) = (1080, 1080);

/// The picture size of a `format` value, or nothing for an unknown one.
pub fn size_of(format: &str) -> Option<(usize, usize)> {
    match format {
        "16:9" => Some(WIDE),
        "9:16" => Some(TALL),
        "1:1" => Some(SQUARE),
        _ => None,
    }
}

// Change the fixed colours here.
const PAPER: &str = "#101418";
const INK: &str = "#F4F1EA";

/// What `--vars` sets. A vars file must hold every key and no other, so that no version
/// shows a placeholder by mistake. The values below show only without `--vars`.
#[derive(Debug, Clone)]
pub struct Vars {
    pub title: String,
    pub subtitle: String,
    /// `#RRGGBB`.
    pub accent: String,
    /// `16:9`, `9:16` or `1:1`.
    pub format: String,
}

impl Default for Vars {
    fn default() -> Self {
        Self {
            title: "Your title".into(),
            subtitle: "Your subtitle".into(),
            accent: "#E8B020".into(),
            format: "16:9".into(),
        }
    }
}

impl Vars {
    pub fn read(path: &Path) -> Result<Self, String> {
        let fail = |e: String| format!("{}: {e}", path.display());
        let text = std::fs::read_to_string(path).map_err(|e| fail(e.to_string()))?;
        let json: serde_json::Value = serde_json::from_str(text.trim_start_matches('\u{feff}'))
            .map_err(|e| fail(e.to_string()))?;
        let mut vars = Self::default();
        let mut slots = [
            ("title", &mut vars.title),
            ("subtitle", &mut vars.subtitle),
            ("accent", &mut vars.accent),
            ("format", &mut vars.format),
        ];
        let given = json.as_object().ok_or_else(|| fail("must be one JSON object".into()))?;
        if let Some(key) = given.keys().find(|key| slots.iter().all(|(name, _)| name != key)) {
            return Err(fail(format!("unknown key {key}")));
        }
        for (key, slot) in &mut slots {
            let value = given.get(*key).ok_or_else(|| fail(format!("{key} is missing")))?;
            **slot = value.as_str().ok_or_else(|| fail(format!("{key} must be text")))?.into();
        }
        let hex = vars.accent.strip_prefix('#').unwrap_or_default();
        if hex.len() != 6 || !hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return Err(fail("accent must look like #RRGGBB".into()));
        }
        if size_of(&vars.format).is_none() {
            return Err(fail("format must be 16:9, 9:16 or 1:1".into()));
        }
        Ok(vars)
    }
}

#[derive(Debug)]
pub struct FilmVideo<'a, const W: usize, const H: usize> {
    pub media: &'a FilmMedia,
    vars: Vars,
    /// Family name and weight of the first font in `media/`, as the renderer knows it.
    font: (String, u16),
}

impl<'a, const W: usize, const H: usize> FilmVideo<'a, W, H> {
    pub fn new(media: &'a FilmMedia, vars: Vars) -> Self {
        let mut fonts = fframes::usvgr::fontdb::Database::new();
        for (data, _file) in media.get_all_font_data() {
            fonts.load_font_data(data.to_vec());
        }
        let face = fonts.faces().next().expect("a font file in media/");
        let font = (face.families[0].0.clone(), face.weight.0);
        Self { media, vars, font }
    }

    /// The largest size up to `size` at which `text` fits 84 % of the width.
    fn fit<'b>(&'b self, frame: &mut Frame, ctx: &FFramesContext<'b, '_>, text: &'b str, mut size: usize) -> usize {
        // Never below 24 px.
        size = size.max(24);
        let (family, weight) = (self.font.0.as_str(), self.font.1);
        while size > 24 {
            let font = FontQuery { family, size, weight, ..Default::default() };
            match frame.text_width(ctx, font, text) {
                Some(width) if width as f32 > W as f32 * 0.84 => size = (size - 4).max(24),
                _ => break,
            }
        }
        size
    }
}

impl<const W: usize, const H: usize> Video for FilmVideo<'_, W, H> {
    const FPS: usize = 30;
    const WIDTH: usize = W;
    const HEIGHT: usize = H;
    const BACKGROUND_COLOR: Color = Color::BLACK;

    // Change the length here.
    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(6.0)
    }

    fn audio(&self) -> AudioMap<'_> {
        // Put sound files into `media/` and place them on the timeline here.
        AudioMap::none()
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        // Sizes and distances below are for a shorter side of 1080 and follow it.
        let u = W.min(H) as f32 / 1080.;
        let title_size = self.fit(&mut frame, ctx, &self.vars.title, (150. * u) as usize);
        // The subtitle never gets larger than the title.
        let subtitle_size = self.fit(&mut frame, ctx, &self.vars.subtitle, ((52. * u) as usize).min(title_size));

        // Change the movement here: times are in seconds.
        let rise = frame.animate(&fframes::timeline!(at 0.2 => 1.0, animate 70.0_f32 => 0.0, Easing::EaseOut));
        let fade = frame.animate(&fframes::timeline!(at 0.2 => 0.8, animate 0.0_f32 => 1.0, Easing::EaseOut));
        let later = frame.animate(&fframes::timeline!(at 1.0 => 1.6, animate 0.0_f32 => 1.0, Easing::EaseOut));
        let travel = frame.animate(&fframes::timeline!(at 0.0 => 6.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        let family = format!("\"{}\"", self.font.0);
        let weight = self.font.1;
        let (cx, cy) = (W as f32 / 2., H as f32 / 2.);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {W} {H}")} width={W} height={H}>
                <rect width={W} height={H} fill={PAPER} />
                // The moving shape: a disc that crosses the frame below the words.
                <circle cx={160. * u + (W as f32 - 320. * u) * travel} cy={H as f32 - 180. * u} r={56. * u} fill={self.vars.accent.as_str()} />

                <g opacity={fade} transform={fframes::Transform::translate(0, rise * u)}>
                    <text x={cx} y={cy - 20. * u} font-family={family.clone()} font-size={title_size} font-weight={weight} fill={INK} text-anchor="middle">
                        {self.vars.title.as_str()}
                    </text>
                    <rect x={cx - 180. * u} y={cy + 30. * u} width={360. * u} height={10. * u} rx={5. * u} fill={self.vars.accent.as_str()} />
                </g>
                <text x={cx} y={cy + 130. * u} font-family={family} font-size={subtitle_size} font-weight={weight} fill={INK} text-anchor="middle" opacity={later}>
                    {self.vars.subtitle.as_str()}
                </text>
            </svg>
        )
    }
}
