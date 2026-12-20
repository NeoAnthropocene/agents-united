<!-- Made from jobs.json, standard.json and the stacks: do not edit; run node scripts/workflow-catalog.mjs page -->
# ComfyUI workflows: from the job to the workflow

Read this before you build, search or load a ComfyUI workflow. Three shelves, in this order:

1. **Ours**: changed or tuned here and tried on a real machine. Start here.
2. **Pinned**: an official template that a stack entry pins, with checked files and a known licence. Choose it through the triage.
3. **Standard**: the official templates of ComfyUI (860 on 2026-12-18). Nobody here has tried them, and the licence of the model is **not** checked.

## Find it, look at it, run it

```bash
node ${CLAUDE_SKILL_DIR}/scripts/workflow-catalog.mjs find enlarge-picture
node ${CLAUDE_SKILL_DIR}/scripts/run-template.mjs show utility_birefnet_v2_remove_background
node ${CLAUDE_SKILL_DIR}/scripts/run-template.mjs run utility_birefnet_v2_remove_background --file jar.png --out media/assets/jar-cutout-a1
```

- **find** takes a job from the tables or the user's own words. It asks the ComfyUI that runs on this computer which workflows are **ready**, names each missing file, and uses the model that the user already has in another precision.
- **look** (run-template.mjs look clip.mp4) says size, length and sound of a clip that the user gave, and puts six of its frames into one picture. No ffmpeg is needed.
- **show** lists what you can set: the files it takes, the prompt, the size, the seed. For ours it adds the words that worked, and it ends with a command to copy. A list of boxes is set as JSON, and --file <node>=none leaves an optional picture out.
- **run** runs ours and the official ones as they are, with only your changes (--file, --set, --seed), waits for other jobs, and writes the result with a record beside it. It refuses to run with the sample text of a template. Beside a clip it puts a picture of six frames, and the record says whether the clip has sound: open it, and take another seed when a frame is blurred or broken. So **never rebuild a workflow from memory**. When the Comfy MCP server is connected, its own tools do the same.

## Rules

- **Ours** comes in three forms: a file of this folder, a name in bold (an official template with our settings; run takes the name), or a script of another Skill, which holds its own settings.
- **The words for ours**, what to look for and what went wrong: the page local-scenarios.md of the Skill generative-media-prompting (its ideogram-playbook.md for run-ideogram.mjs). Read it before you write the prompt.
- **Read the line "Another film job?"** that find prints. A person and a product in one shot, copied moves, a longer shot: each is a job of its own with a workflow of its own, not "image to video" with a still made first. A film of several shots is the other way round: one start picture, and every shot cut from it.
- **Little free memory on the graphics card is no reason to change the plan** while ComfyUI itself runs there: it empties its own models for the next job.
- **A pinned one** goes through the triage first: its licence question, then its files.
- **A standard one**: read the licence on the model page before the first run and give it to run (--licence). A personal-only licence rules out a client job.
- **A missing file**: ask through the lead, with size and licence. Nothing is fetched before a yes.
- **A missing node** is third-party code or a newer ComfyUI. The user decides; never install it.
- **A paid service** (find --services) sends the file away and costs credits. That is option B of the triage, never a silent choice, and run refuses it.
- **Afterwards**: open the result, and put the workflow name, the files and the seed in the provenance record. Did other settings do better? Name the workflow and the settings in your report, so they can join the first shelf.

## Pictures

| The user says something like | Job | Ours | Pinned | Standard, most used first |
|---|---|---|---|---|
| "make a picture of ...", "a poster that says ..." | **new-picture**<br>triage: image | run-ideogram.mjs picture (generative-media-prompting): a poster with exact words, from a JSON caption<br>**quick-photo**: a photograph from words in about 4 seconds, one megapixel, with a maker's text helper left out: write the whole scene yourself<br>**large-photo**: a photograph at 2048 pixels in one go, about 45 seconds. More steps than the 25 of the template cost time and showed no gain. Non-commercial licence | image_z_image_turbo<br>image_moss_image_t2i<br>image_qwen_image_2_1_t2i<br>image_ideogram_4_6_text_to_image<br>image_z_image_turbo_int8<br>image_flux3_klein_distilled_t2i | image_krea2_turbo_t2i<br>image_minimax_h3_image_t2i<br>image_moss_image_base_t2i<br>(52 more, 49 paid) |
| "swap the product", "change the date", "her skin looks like plastic", "make it look less pasted" | **change-picture**<br>triage: image-edit | run-ideogram.mjs replace, words, skin, frame, blend (generative-media-prompting): one fixed setting per request, from the Ideogram playbook<br>**photo-edit**: take a person or an object away, or put the same person into a new scene, about 8 seconds. Adds letters of its own on books and signs: say "no text" | image_qwen_image_2_1_image_edit<br>image_ideogram_4_6_image_edit<br>image_moss_image_edit<br>image_flux3_klein_distilled_image_edit | image_minimax_h3_image_edit<br>image_qwen_image_2_1_turbo_image_edit<br>image_qwen_image_edit_2509<br>(34 more, 69 paid) |
| "try a red jacket on this man" | **try-on**<br>triage: image-edit | run-ideogram.mjs outfit (generative-media-prompting): quick drafts or a final, the rest of the photo stays | - | -<br>(5 paid) |
| "make it night", "a warm evening light" | **relight**<br>triage: image-edit | run-ideogram.mjs light (generative-media-prompting): another light or weather for the whole picture | - | image_qwen_image_edit_2509_relight<br>templates_rob_portrait_light_migration.app<br>templates-portrait_light_migration<br>(4 paid) |
| "as a linocut", "in the style of this picture" | **use-a-style** | run-ideogram.mjs restyle (generative-media-prompting): another technique from words | - | image_krea2_turbo_int8_image_style_reference<br>templates_rob_image_to_real.app<br>templates-image_to_real<br>(2 more, 12 paid) |
| "make it larger", "sharper for print", "repair this old photo" | **enlarge-picture** | [image_seedvr2_keep_grain.json](image_seedvr2_keep_grain.json): twice as large and sharper, with the colours and the paper or film grain of the source (the template alone shifts the colours and smooths the grain away). SeedVR2 is Apache-2.0 | - | utility_seedvr2_7b_int8_upscale_image<br>utility_seedvr2_3b_int8_upscale_image<br>utility_z_image_turbo_2k_upscaler.app<br>(2 more, 23 paid) |
| "remove the background", "a transparent PNG" | **cut-out** | - | utility_rmbg3_remove_background<br>utility_image_segment_wevisone_vl<br>utility_birefnet_remove_background<br>utility_birefnet_v2_remove_background | image_qwen_image_2_1_background_removal<br>(2 paid) |
| "make it wider", "we need it as a banner" | **extend-picture** | [image_flux3_new_frame.json](image_flux3_new_frame.json): the same picture in a wide or tall frame, about 7 seconds. Say on which side it goes on, and how large the subject stays | - | flux_fill_outpaint_example<br>image_flux.1_fill_dev_OneReward<br>(5 paid) |
| "change only this marked area" | **repair-area** | - | - | flux_fill_inpaint_example<br>image_anima_lllite_image_inpainting<br>image_qwen_image_instantx_inpainting_controlnet<br>(3 paid) |
| "the same layout, another scene", "follow this sketch" | **follow-a-layout**<br>triage: image-control | **layout-boxes**: a poster with words and pictures where your boxes are (a list in pixels of the canvas, for 25.editor_state and 25.last_incoming). Counts are not exact: three dumplings became four<br>**photo-edit**: a pencil sketch becomes a photograph with every object in its place | image_moss_image_color_depth_control | image_z_image_turbo_fun_union_controlnet<br>image_qwen_image_instantx_controlnet<br>flux_canny_model_example<br>(11 more, 2 paid) |
| "the same thing from the side" | **new-angle** | **turn-the-object**: the same object from another side: a teapot and a carton turned, with glaze and label kept. Say which side becomes visible. Non-commercial licence<br>**photo-edit**: the same for a simple box, where a sale needs a licence that allows it. It did not turn a teapot | - | template_qwen_multiangle.app<br>templates-1_click_multiple_character_angles-v1.0<br>templates-1_click_multiple_scene_angles-v1.0 |
| "put this character into that picture" (a real person only with consent) | **swap-person** | [image_flux3_two_pictures.json](image_flux3_two_pictures.json): a person or an object of the second picture in the first one, which keeps its frame and light, about 13 seconds | - | image_minimax_h3_image_character_swap |
| "give me the layers of this picture" | **split-layers** | - | - | image_qwen_image_layered<br>image_qwen_image_layered_control<br>(2 paid) |
| "a mask of the bottle" | **select-part** | - | - | utility_image_segment_sam3<br>utility_face_detection_mediapipe |
| "the depth of this photo", "its pose" | **picture-maps** | - | utility_moge3_geometry_estimation<br>utility_depth_anything3_image_depth_estimation<br>utility_moge_depth_estimation | image_marigold_v2_surface_normal_estimation<br>image_marigold_v2_albedo_estimation<br>image_marigold_v2_depth_estimation<br>(3 more) |
| "a 360 degree view", "a sky for my 3D scene" | **panorama** | - | - | template_qwen_Image_2512_360_lora<br>(1 paid) |
| "an SVG of ..." (our own way: draw it with code) | **vector** | - | - | -<br>(10 paid) |

## Film

| The user says something like | Job | Ours | Pinned | Standard, most used first |
|---|---|---|---|---|
| "bring this picture to life" | **image-to-video**<br>triage: image-to-video | **clip-first-look**: two small seconds from a still, to judge the movement before the full clip. Say how far the movement goes and where it ends, and compare three seeds: 'slowly lifts' alone hardly moved. For an exact end use clip-to-a-place. Its own sound track can be almost silent<br>**talking-clip**: a person in your picture moves and says your line, with sound: 5 seconds in about a minute, 10 seconds in about two. Give every second a part. For the final take video_minimax_h3_i2v with its own 20 steps. The H3 licence leaves out the EU, the UK, South Korea and the USA: take video_ltx2_5_i2v there<br>[video_h3_strong_movement.json](video_h3_strong_movement.json): a picture with running, jumping or a fast camera, 5 seconds with sound in about 50 seconds, with the Pika H3 Flex LoRA in six steps. A running dog moved more freely and stayed in the frame; for a spoken line talking-clip was cleaner. The H3 licence leaves out the EU, the UK, South Korea and the USA: take video_ltx2_5_i2v there | video_minimax_h3_i2v<br>video_ltx2_5_i2v<br>video_wan2_2_5B_ti2v | video_ltx2_3_i2v<br>video_wan2_2_14B_i2v<br>video_fastvideo_fasth3_i2v<br>(11 more, 48 paid) |
| "a short film of ..." | **text-to-video**<br>triage: text-to-video | **quick-film**: a shot from words alone, 5 seconds with sound in about a minute, half the time of the template. Keep the 8 steps. The H3 licence leaves out the EU, the UK, South Korea and the USA: take video_ltx2_5_t2v there | video_minimax_h3_t2v<br>video_ltx2_5_t2v | video_pika_h3_flex_t2v<br>video_wan2_2_14B_t2v<br>video_fastvideo_fasth3_t2v<br>(11 more, 55 paid) |
| "from this picture to that one" | **first-last-frame** | **picture-to-picture**: five seconds from your first picture to your last one, with sound, in about 57 seconds at 864 x 480 and 137 at 1344 x 768, with the Pika H3 Flex LoRA: she lifted a teapot and poured, the spout stayed on its side in four of four takes. The size is the size of the first picture. The H3 licence leaves out the EU, the UK, South Korea and the USA: take square-product-turn there<br>**clip-to-a-place**: two small seconds that start at the first picture and stop at the last one, when the movement must end at an exact place. Give width and height in the shape of your pictures<br>[video_h3_start_and_end.json](video_h3_start_and_end.json): five seconds from your first picture to your last one, with sound: a product turned and its label stayed sharp. Make both pictures in the same shape. The H3 licence leaves out the EU, the UK, South Korea and the USA: take square-product-turn there<br>**square-product-turn**: the same with LTX 2.5 in 1024 x 1024, 5 seconds with sound in about 80 seconds: a carton turned and its label stayed sharp. A sale is free below US$10 million revenue a year | - | video_pika_h3_flex_fl2va<br>video_ltx2_5_flf2v<br>video_wan2_2_14B_flf2v<br>(5 more, 18 paid) |
| "a film with this product and this person" | **references-to-video** | **person-and-product**: one picture of a person and one of a product, and they act together in a new scene, 5 seconds with sound in about 65 seconds. Its fast LoRA is the one for references (ref2v); the one for a start picture (fl2v) gave ghosts. For one shot. For a film of several shots make one start picture (the place, then the person, then the product, with image_flux3_two_pictures) and cut each shot from it. The H3 licence leaves out the EU, the UK, South Korea and the USA | - | video_minimax_h3_r2v<br>video_pika_h3_flex_ref2va<br>video_fasth3_ominiref_r2v<br>(3 more, 32 paid) |
| "follow this movement or this camera path" | **steer-video** | - | - | video_wan_vace_14B_v2v<br>video_ltx2_3_ic_lora<br>video_minimax_h3_fun_controlnet_union<br>(8 more, 1 paid) |
| "let the character move as in this clip" | **move-like-this-video** | [video_h3_move_like_this.json](video_h3_move_like_this.json): the person of your picture makes the moves of a clip, in a new place, 5 seconds in a little over two minutes. Its own sound is a voice talking nonsense (six of six clips): put yours on with the job add-sound. Only the moves come from the clip. Give both the same shape, and film the moves closer than head to feet when the face matters. A real person's picture or performance only with consent. The H3 licence leaves out the EU, the UK, South Korea and the USA<br>**moves-for-a-figure**: the same, but the figure comes from your words: a tin robot made every move of the dancer. The H3 licence leaves out the EU, the UK, South Korea and the USA | - | video_wan_animate2<br>video_wan_animate2_distilled<br>video_wan_ati<br>(1 more, 2 paid) |
| "put our character into this clip" (a real person only with consent) | **replace-person-in-video** | - | - | video_wan21_scail2_character_replacement<br>video_wan21_scail2_character_replacement_int8<br>(4 paid) |
| "let her say this line" (a real person only with consent) | **lip-sync** | [video_h3_same_person_and_voice.json](video_h3_same_person_and_voice.json): the person of a picture says a new line in a new scene, with the voice of your sound file as the example. Whether the voice is alike is for the user to hear. The H3 licence leaves out the EU, the UK, South Korea and the USA | - | video_ltx2_3_ia2v<br>video_wan2_2_14B_s2v<br>video_ltx2_3_id_lora<br>(2 more, 16 paid) |
| "remove the sign from the clip", "make it look like clay" | **change-video** | - | - | video_bernini_r_video_editing<br>video_wan_vace_inpainting<br>utility_void_video_inpainting<br>(4 more, 23 paid) |
| "make the shot longer", "the next shot with the same woman", "make it wider" | **extend-video** | [video_h3_next_shot_same_people.json](video_h3_next_shot_same_people.json): the next shot of a film: it starts from the last 22 frames and their sound, and one picture of the person, one of the product and one frame of the film keep all three the same, also when she left the view and comes back. About 100 seconds for 5 to 6 new seconds; give the result back in for the shot after it. The sound can change suddenly at a join. The H3 licence leaves out the EU, the UK, South Korea and the USA<br>[video_h3_continue_with_sound.json](video_h3_continue_with_sound.json): your clip goes on for 5 more seconds, and its last 22 frames and their sound lead into the new part, so movement and sound do not break. For a clip of 24 frames a second with sound. The H3 licence leaves out the EU, the UK, South Korea and the USA | - | video_minimax_h3_i2v_continuation<br>video_wan_vace_outpainting<br>(4 paid) |
| "put this sound on the clip", "use our own music for the film" | **add-sound** | [video_own_sound.json](video_own_sound.json): your own sound on a clip in place of its track, without ffmpeg or a model. A longer sound is cut at the end of the clip, a shorter one ends in silence | - | - |
| "the clip in 4K" | **enlarge-video** | **clip-twice-as-large**: twice as large and sharper, with the sound and the colours kept: 5 seconds took two and a half minutes. For a longer clip or less memory add 66:105.value=true and 66:99.temporal_overlap=2, a little softer | - | utility_relayvsr_video_x4_upscale<br>utility_seedvr2_3b_int8_upscale_video<br>utility_relayvsr_video_x2_upscale<br>(1 more, 9 paid) |
| "smoother", "slow motion" | **smooth-video** | **half-speed**: slow motion: twice the frames at the same rate, a clip of 2 seconds becomes 4, in 6 seconds. The sound keeps its old length: give it a new one with video_own_sound | - | utility_video_frame_interpolation |
| "the person without the background" | **cut-out-video** | - | - | -<br>(6 paid) |
| "the depth or the pose of this clip" | **video-maps** | - | - | utility_video_segment_sam3<br>utility_depth_anything3_video_depth_estimation<br>utility_sdpose_ood_video_to_pose_map<br>(1 more) |

## Sound

| The user says something like | Job | Ours | Pinned | Standard, most used first |
|---|---|---|---|---|
| "music for the film", "a song about ..." | **music**<br>triage: music | - | audio_ace_music_flash<br>audio_minimax_music_3<br>audio_yue2_text2music | audio_ace_step1_5_xl_turbo<br>audio_ace_step1_5_xl_sft<br>audio_ace_step_1_5_checkpoint<br>(6 more, 12 paid) |
| "my own recording in another style" | **music-cover**<br>triage: music-cover | - | audio_yue2_music_cover | - |
| "the sound of a door" | **sound-effect**<br>triage: sfx | - | audio_stable_audio_3_medium | audio_stable_audio_example<br>audio_stable_audio_3_medium_base<br>(4 paid) |
| "read this text aloud" (a real voice only with consent) | **speech**<br>triage: speech | - | - | -<br>(20 paid) |
| "only the voice", "without the music" | **split-audio**<br>triage: isolation | - | - | -<br>(1 paid) |
| "write down what is said" | **transcribe**<br>triage: transcription | - | - | -<br>(3 paid) |

## 3D

| The user says something like | Job | Ours | Pinned | Standard, most used first |
|---|---|---|---|---|
| "a 3D model of this photo" | **image-to-3d**<br>triage: 3d-from-image | - | - | 3d_pixal3d_trellis2_image_to_model<br>3d_hunyuan3d-v2.1<br>3d_hunyuan3d_image_to_model<br>(32 paid) |
| "I have the front and the back" | **views-to-3d**<br>triage: 3d-from-views | [3d_pixal3d_front_back.json](3d_pixal3d_front_back.json): a coarse mesh from a front and a back picture | 3d_pixal3d_multi_views | 3d_hunyuan3d_multiview_to_model<br>3d_hunyuan3d_multiview_to_model_turbo<br>(8 paid) |
| "more surface detail on this model" | **refine-3d**<br>triage: 3d-refine | [3d_direct3d_v3_refine_front_back.json](3d_direct3d_v3_refine_front_back.json): Direct3D-V3 refine with the front and the back picture<br>[3d_direct3d_v3_refine_four_views.json](3d_direct3d_v3_refine_four_views.json): the same with the left, back and right pictures | - | - |
| "paint this model like the photo" | **texture-model**<br>triage: 3d-texture | [3d_ultratex_one_image.json](3d_ultratex_one_image.json): UltraTex textures from the front picture alone<br>[3d_ultratex_views.json](3d_ultratex_views.json): the same from the front and ready pictures of the other sides | 3d_ultratex_texture_3d_model | -<br>(2 paid) |
| "a 3D model of a ..." without a picture | **text-to-3d** | - | - | -<br>(14 paid) |
| "a photo-real 3D view" (not a mesh) | **splat** | - | - | 3d_triposplat_image_to_gaussian_splat<br>3d_idol_image_to_gaussian_splat |
| "a seamless wood material" | **material** | - | - | image_tatami_t2mat<br>image_tatami_i2mat<br>(3 paid) |
| "the room in this photo as geometry" | **scene-to-3d** | - | - | 3d_moge_perspective_to_mesh<br>3d_moge_panorama_to_mesh |
| "the body of this person as a mesh" | **body-to-3d** | - | - | utility_sam3d_body |

## Other

| The user says something like | Job | Ours | Pinned | Standard, most used first |
|---|---|---|---|---|
| text from a local language model inside ComfyUI | **write-text** | - | - | llm_qwen3vl_text_gen<br>llm_qwen3_5_text_gen<br>llm_gemma4_text_gen<br>(1 more, 21 paid) |
| "four pictures in one grid", a list of prompts, masks and colour | **basics** | - | - | utility_image_stitch<br>basic_mask_operations_and_compositing<br>basic_switch_node<br>(2 more) |

## Where this comes from

The standard shelf is the official template repository, https://github.com/Comfy-Org/workflow_templates, at commit e52633be89a8079ed74e1bfe9b5226accfa2e00f, read 2026-12-18, kept in [standard.json](standard.json); the jobs and our own shelf are in [jobs.json](jobs.json). MIT for the workflow files. Each model has its own licence, and this list does not know it. Pictures of most of them: https://comfy.org/hub/workflows/ (the gallery). The user's own ComfyUI carries the templates of its version, which can be fewer. Jobs are ours, sorted by rules from the official names and tags, so a template can sit under a neighbouring job.
