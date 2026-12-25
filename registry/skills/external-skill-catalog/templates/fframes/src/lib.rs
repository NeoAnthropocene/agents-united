//! A starter film: a title, a subtitle and one moving shape, 6 seconds.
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

// Change the size and frame rate here (and FPS below).
pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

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
}

impl Default for Vars {
    fn default() -> Self {
        Self {
            title: "Your title".into(),
            subtitle: "Your subtitle".into(),
            accent: "#E8B020".into(),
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
        Ok(vars)
    }
}

#[derive(Debug)]
pub struct FilmVideo<'a> {
    pub media: &'a FilmMedia,
    vars: Vars,
    /// Family name and weight of the first font in `media/`, as the renderer knows it.
    font: (String, u16),
}

impl<'a> FilmVideo<'a> {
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
        let (family, weight) = (self.font.0.as_str(), self.font.1);
        while size > 24 {
            let font = FontQuery { family, size, weight, ..Default::default() };
            match frame.text_width(ctx, font, text) {
                Some(width) if width as f32 > WIDTH as f32 * 0.84 => size -= 4,
                _ => break,
            }
        }
        size
    }
}

impl Video for FilmVideo<'_> {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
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
        let title_size = self.fit(&mut frame, ctx, &self.vars.title, 150);
        let subtitle_size = self.fit(&mut frame, ctx, &self.vars.subtitle, 52);

        // Change the movement here: times are in seconds.
        let rise = frame.animate(&fframes::timeline!(at 0.2 => 1.0, animate 70.0_f32 => 0.0, Easing::EaseOut));
        let fade = frame.animate(&fframes::timeline!(at 0.2 => 0.8, animate 0.0_f32 => 1.0, Easing::EaseOut));
        let later = frame.animate(&fframes::timeline!(at 1.0 => 1.6, animate 0.0_f32 => 1.0, Easing::EaseOut));
        let travel = frame.animate(&fframes::timeline!(at 0.0 => 6.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        let family = format!("\"{}\"", self.font.0);
        let weight = self.font.1;
        let (cx, cy) = (WIDTH as f32 / 2., HEIGHT as f32 / 2.);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={PAPER} />
                // The moving shape: a disc that crosses the frame below the words.
                <circle cx={160. + (WIDTH as f32 - 320.) * travel} cy={HEIGHT as f32 - 180.} r="56" fill={self.vars.accent.as_str()} />

                <g opacity={fade} transform={fframes::Transform::translate(0, rise)}>
                    <text x={cx} y={cy - 20.} font-family={family.clone()} font-size={title_size} font-weight={weight} fill={INK} text-anchor="middle">
                        {self.vars.title.as_str()}
                    </text>
                    <rect x={cx - 180.} y={cy + 30.} width="360" height="10" rx="5" fill={self.vars.accent.as_str()} />
                </g>
                <text x={cx} y={cy + 130.} font-family={family} font-size={subtitle_size} font-weight={weight} fill={INK} text-anchor="middle" opacity={later}>
                    {self.vars.subtitle.as_str()}
                </text>
            </svg>
        )
    }
}
