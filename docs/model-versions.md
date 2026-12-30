# Fighter model versions

Every version of the fighter model (`public/models/samurai.glb`, made from `art/fighters/samurai.blend`) that has shipped to the live game, newest first. Kami and Sumi share one model; Sumi's colours are swapped in the game, so the pictures show both in Kami's colours.

Each version is kept in `art/fighters/versions/`: the game file (`samurai-vN.glb`), its Blender file (`samurai-vN.blend`) and front pictures. **To bring an old version back**, ask Claude to "restore fighter model vN": it copies those two files over the current ones and opens a PR.

**Rule for every PR that changes the model:** add a row here, and save the new version's `.glb`, `.blend` and pictures in `art/fighters/versions/` (the number goes up by one).

| Version | Shipped | PR / live build | What changed |
|---|---|---|---|
| **v7** (current) | (on merge) | The PR that adds this row | "Open sleeves" (Marz's pick, D2). The body turns side-on; the big wave sleeves hang loose from the shoulders, and bare arms with cloth wraps come out in front, straight, with a real wrist and no elbow to fold. Tall collar, and a sash with a knot and tails, from Marz's model guide. In the game's drawing: stacked sheets with soft shadows, black card lines, a wider cream rim, and embossed paper texture. |
| v6 | 2026-12-28 | [#117](https://github.com/MarcialPimentel/papercut/pull/117) | The arms get an elbow, so both fists stay on the sword's handle in every pose. New sleeves: Kami's hang wide with a wave cuff, Sumi's are slim with a cord at the wrist. (The thick black edge is fixed in the game's drawing, not in this file.) |
| v5 | 2026-11-04 | [#81](https://github.com/MarcialPimentel/papercut/pull/81) | Sumi's sleeves get a sloped shoulder like Kami's (the flat top looked boxy). The outfits cover the whole body again: Waves adds a row of waves above the coat hem and puts the crest back on Kami's sleeves; Stripes runs down the coat in the set's main colour. |
| v4 | 2026-11-04 | [#79](https://github.com/MarcialPimentel/papercut/pull/79), build 1acdcce | Both fighters traced from Marz's clean front-view drawing (`art/fighters/reference/kami_front.webp`): a stacked paper kimono with tilted topknot, tall collar, big hanging sleeves with cream wave cuffs, long cream coat, three-part obi, apron, three hakama strips. Shoulders lower and narrower; arms the same length, so poses and reach are unchanged. Sumi's sleeves reach the wrist, with her crest and cord at the wrist. |
| v3 | 2026-11-03 | [#67](https://github.com/MarcialPimentel/papercut/pull/67), build 11bff80 | Sumi wears her long hair down instead of the straw hat. |
| v2 | 2026-11-02 | [#46](https://github.com/MarcialPimentel/papercut/pull/46), build 6d1d1b0 | Kami and Sumi get their own pieces: Kami's topknot and wide sleeves, Sumi's straw hat and tied-back sleeves with bare forearms. |
| v1 | 2026-11-02 | [#26](https://github.com/MarcialPimentel/papercut/pull/26), build 0d768ef | The first papercraft samurai from the Blender model guide: one look for both fighters, built by hand in Blender. |

## Pictures

| | Kami | Sumi |
|---|---|---|
| **v7** | ![v7 Kami](../art/fighters/versions/samurai-v7-kami.png) | ![v7 Sumi](../art/fighters/versions/samurai-v7-sumi.png) |
| **v6** | ![v6 Kami](../art/fighters/versions/samurai-v6-kami.png) | ![v6 Sumi](../art/fighters/versions/samurai-v6-sumi.png) |
| **v5** | ![v5 Kami](../art/fighters/versions/samurai-v5-kami.png) | ![v5 Sumi](../art/fighters/versions/samurai-v5-sumi.png) |
| **v4** | ![v4 Kami](../art/fighters/versions/samurai-v4-kami.png) | ![v4 Sumi](../art/fighters/versions/samurai-v4-sumi.png) |
| **v3** | ![v3 Kami](../art/fighters/versions/samurai-v3-kami.png) | ![v3 Sumi](../art/fighters/versions/samurai-v3-sumi.png) |
| **v2** | ![v2 Kami](../art/fighters/versions/samurai-v2-kami.png) | ![v2 Sumi](../art/fighters/versions/samurai-v2-sumi.png) |
| **v1** | ![v1](../art/fighters/versions/samurai-v1-kami.png) | (same model as Kami) |

The pictures up to v6 are flat Blender renders; the game adds the ink lines, the cream rim and the colour of Sumi's cord. From v7 they are taken in the game, because the paper texture and the arms' length are the game's.
