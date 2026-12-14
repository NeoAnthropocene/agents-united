# ComfyUI templates for the 3D lane

Each file is a ComfyUI workflow, shipped as the user loads it. Load one only after the user picked the entry it belongs to. The 3D-refine and 3D-texture guides (one folder up) say which inputs each takes and how to run it.

- [3d_pixal3d_front_back.json](3d_pixal3d_front_back.json): Pixal3D, a coarse mesh from a front and a back picture (3d-from-views).
- [3d_direct3d_v3_refine_front_back.json](3d_direct3d_v3_refine_front_back.json): Direct3D-V3 refine of an existing mesh, with the back picture as an extra view (3d-refine).
- [3d_direct3d_v3_refine_four_views.json](3d_direct3d_v3_refine_four_views.json): the same with the left, back and right pictures.
- [3d_ultratex_one_image.json](3d_ultratex_one_image.json): UltraTex textures from the front picture alone (3d-texture).
- [3d_ultratex_views.json](3d_ultratex_views.json): UltraTex textures from the front and ready pictures of the other sides.
