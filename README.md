# Windhorse · Storm over the Altai

A first-person Mongolian-inspired horse race for one player and five computer riders. This is a fictional route and competition.

## Play on a Mac

1. If you have the ZIP, double-click it to extract it in Finder.
2. Open **Windhorse-Altai.html** at the top of the extracted folder. To use Chrome, Control-click the HTML file and choose **Open With → Google Chrome**. You can also drag that file into a Chrome window.
3. Select a difficulty on the main menu. **Medium** is the default. Choose **Full race** for the 3.6 km route from the camp. **Forest start** covers the final 2.33 km. **Choose section** lets you begin at any of the nine stages and ride to the summit.
4. Hold **W** as the countdown ends. The horse follows bends. Steer around slower riders, jump rocks and fallen trees and save some stamina for the last climb.
5. Ride through the snowy finish gate. Crossing the line records your time and position automatically. Your horse slows among the spectators and snow-covered gers beyond the gate.

The HTML works offline. It contains the models, engine, art, sound effects and music. A desktop keyboard and WebGL 2 with graphics acceleration are required. The game runs without Blender, a web server or a package manager.

## Inspect the horses and riders

Open **Riders** from the main menu to see the five opponents and their mounts. Drag to orbit and tilt the camera. Scroll to zoom. Select **Close up**, then **Rider** for a portrait. Select **Horse** for a head study and **Full view** to pull back. These views track the head as the horse moves. Use the on-screen arrows or the left and right arrow keys to switch riders. The up and down arrow keys rotate the camera.

Select **Gallop** for a slow-motion pass on the steppe. Watch the rider settle into the saddle, the reins follow the rider’s hand and the hooves touch down in sequence. **Stand** lets the horse settle. **Menu** or **Esc** returns to the title screen. This view uses the race models with a separate clock and does not change a best time.

## Route

From the encampment, ride across the open steppe and down into Emerald Valley. Two short streams cross the grassland. The treeless steppe and valley give way to rainy forest. Channels wind around grass banks on both sides of the trail at Three Fords. The route crosses the main river three times before turning into Ochre Gorge. Beyond the high pass, follow the snow-covered pines to the final climb along Summit Ridge. The full course has 39 natural obstacles. Watch for ledges in the steppe, mossy stones in the valley, fallen pines in the forest, driftwood at the fords, broken shale in the gorge, slate on the high pass, downed spruce in the snow and snow-capped rocks along the summit. Steer around the ends or jump them.

### Finding the new scenery

| Choose section | Race distance at entry | Water crossings along the trail |
| --- | --- | --- |
| Open steppe | 126 m | 153–161 m, an 8 m brook |
| Emerald valley | 615 m | 664–679 m, a 15 m stream |
| Three fords | 1,655 m | 1,692–1,732 m, 1,840–1,892 m and 2,006–2,061 m |

Distances count from the encampment. The display during the race counts down to the summit. The mossy outcrop after the valley stream sits at 705 m so riders have room to jump. Short streams slow the horse less than the broad rivers.

## Gameplay preview

**Windhorse-Preview.mp4** shows 44 seconds of racing at 1280 × 720 and 60 frames per second on the High graphics setting. It combines runs from the camp and section starts with the HUD hidden, as with **H**. The recording uses scripted riding inputs, the regular five computer rivals, normal race physics and the cameras available during play. Each run starts with a fresh spear.

Open **Windhorse-Comparison.html** offline to compare eight matching frames from the previous landscape comparison, recorded before the saber and pain effects were added. Choose a scene and drag the divider, or use **Previous** and **Updated** to see either full frame. **Windhorse-Comparison.jpg** shows all eight pairs, with the previous preview on the left.

| Time | In the race |
| --- | --- |
| 0:04 | Saber strike and shield defense on the steppe |
| 0:09 | Right kick at the valley stream |
| 0:12 | The forest comes into view beyond the grassland |
| 0:17 | A shield deflects the throw in the forest |
| 0:21 | The spear hits a rider beside the ford |
| 0:25 | Left kick in the river |
| 0:32 | A horse hit brings down both horse and rider |
| 0:39 | The approach to the summit village |

## Bot difficulty

| Mode | How rivals ride and fight |
| --- | --- |
| Low | Riders take longer to prepare a strike and react slowly to threats. |
| Medium | Riders look for a free flank, time their blocks and adjust their line as a target moves. |
| High | Riders anticipate where a target will be, look for counterattacks, break off against a raised shield and seek a safer lane when wounded. |

All three modes use the same starting health, weapon reach, damage and speed limits. **Race again** keeps your current difficulty. Return to the main menu to change it. Each starting section has a separate best time per difficulty. The shorter course has its own records. Times from the 4.8 km route remain separate.

## Controls

| Key or button | Action |
| --- | --- |
| W or ↑ | Gallop. Release to canter. |
| S or ↓ | Slow down |
| A / D or ← / → | Steer across the trail |
| Hold Shift | Sprint. Release to recover stamina. |
| Space | Jump. Aim to take off about half a second before an obstacle. |
| J or left click | Turn and swing at the closest rider in reach. A gold name marks the target. |
| Hold K or right click | Turn and guard. The next blade that can reach you takes priority over other riders. A block gives a short speed boost. |
| L | Kick the nearest rider alongside. A gold boot and arrow show when and where to kick. Costs 35 stamina. |
| Q / E | Optional manual glance left or right |
| F | Ready the spear or put it away |
| Mouse or arrow keys while aiming | Move the crosshair. Use W, A, S and D to ride. |
| J or left click while aiming | Throw the spear once per race |
| X | Leave a third-person action shot early |
| H | Hide or show the race display after the countdown |
| G | Save an in-game PNG photo without the interface |
| Escape or P | Pause or resume |
| M | Mute or unmute |

The automatic turn leaves steering under your control. If nobody is near, the saber swing or shield lift follows your current view. The camera eases back after the exchange. Use a short tap for a quick guard or keep K down through the attack.

### Side kick

Ride level with a rival on either side. Release guard, stow the spear if aiming, and tap **L** while the boot lights up. The rider shifts out of the saddle toward the closest eligible rival, braces the opposite foot and drives the heel into the opponent. Both horses must be on the ground. There is no need to turn with **Q** or **E**.

The kick starts within 1.5 metres, with the rival at most 0.68 metres ahead or behind. An unavailable kick costs nothing. Once the move begins, it spends 35 stamina. Match speed through the quarter-second windup. A rival who moves out of reach can escape. A connecting kick unseats the rider at any health and leaves their horse running. Allow 1.45 seconds between kicks, then tap again for another attack.

### Slow motion

Close hits, counterattacks and blocks timed within 0.42 seconds of raising the shield can trigger a brief slowdown in the saddle. These close-ups are spaced at least 1.7 seconds apart.

A kick briefly shows both riders from ahead. A throw starts over your shoulder as you draw back your arm. The camera follows the red pennant and the point of the spear and shows a deflection if it hits a shield. A near miss returns the view to the saddle as the spear clears the rider. On a hit the camera tracks the fall through landing. A finishing saber strike or a nearby rival knocking another rider off can also trigger a landing shot. As the rider comes to rest, the view blends back into the saddle and the race eases back to full speed. Steering stays active.

Press **X** to return early. The spear continues along the same path. A new attack, guard or jump also leaves the shot. The camera can return early when an obstacle, attack or the finish line needs your attention. **Settings → Reduce camera motion** keeps a smaller automatic turn and disables the camera cuts, impact zoom and slow motion.

### Riding and combat

The water slows your horse and snow makes steering less responsive. The saber cuts toward the nearest eligible rider. A strike connects about 0.23 seconds into the swing. A rival who moves out of range can evade the blow, and a guard raised before contact can deflect it. A hit slows the rider temporarily.

A saber cut marks the attacker’s blade and the wounded rider. Stains accumulate until the next race. Blocks, kicks, misses and spear throws leave the saber unchanged. Each rider has a short pain reaction on a body hit, with a stronger sound for heavy blows. The **Rider voices** slider controls these sounds along with the Mongolian dialogue. Horse hits use the horse sound.

Choose **Riders** from the menu to see Altan’s fitted metal face guard, horsehair plume and stitched chest strap. **Windhorse-Altan.jpg** is a capture from that view.

## Throwing the spear

Press **F** to draw your spear. Aim the crosshair at an exposed part of the rider or horse and press **J** or left-click to throw. The crosshair turns white when the spear is ready. A throw requested during the draw starts as soon as your hand is in position. The spear carries your horse’s momentum and drops under gravity. Lead a rider moving across your view and aim a little higher at long range. There is no automatic targeting for throws.

If the spear first touches a shield, even one slung across a rider’s back, it glances away without dealing damage. A spear that hits a rider unseats them even at full health. Their horse continues ahead. A spear that hits a horse brings down both horse and rider. A deflection or a miss uses your one throw. Your saber returns automatically after the throw. To save the spear, stow it with **F** or guard with **K** before throwing. A hit or obstacle collision can interrupt the draw. You keep the spear until it leaves your hand. Starting a new race restores it.

## Health and falls

Each rider starts with 100 health. Your red bar sits below stamina. The number by a nearby opponent’s name is their remaining health. A glancing hit costs 6 health. A close strike, a counter or a strike during a block boost costs 12. A successful guard costs no health. A hit produces a brief blood splash. More damaging hits throw more droplets. Stains build up on the struck side of each rival’s armor and on your forearm guards. They remain for the race. Saber strikes during the 1.05 seconds of recovery do no additional damage.

The saber tracks a moving opponent as it cuts. J and L keep their assisted range and timing. A sweep against the posed body at contact determines where the strike lands. Spear flight uses continuous collision checks against the moving shield, rider and horse. A blow high on the body can turn the shoulders, while a lower blow can push the hips out first. A shield takes the force through the wrist. Hits also affect the rider’s expression and the placement of stains on armor.

At zero health, a 16-point ragdoll takes over from the riding pose. It carries the rider’s speed and jump into the fall. The helmet, trunk, shoulder girdle, limbs and back shield move under gravity with joint limits. The solver advances at 120 Hz, checks the terrain under each point and interpolates between steps for the camera. The first substantial body contact sets the landing time. Friction and rebound govern the slide.

On a horse hit, the mount has its own animated collapse. The strike location affects how the horse pitches and which legs fold first. The camera rises so you can see the two land separately. Dust, snow or spray follow the two paths. The rider’s armor stays clean on a horse hit. The rider leaves the rankings and no further strikes can target them. The position counter and results include only surviving riders. If you fall, your run ends without recording a finish time. **Race again** resets everyone’s health and starts at the same section. **Reduce camera motion** also skips the rival landing shot and reduces the tilt of your own fall.

## Graphics and sound

The road has shallow winding ruts, loose gravel, broken grass and windblown snow. These details affect hoof placement and the marks left behind. Jump timing, obstacle collisions and river depth still use the original course. Watch the wet sediment at the bank as the horses enter a ford. The plume above each hoof fades before the ripples do.

The first-person gear shares the sky and ground lighting of the course. Brushed metal, hide, woven cloth and the wooden spear use different surface treatments. Two layers of foothills move against the original distant mountain panorama. The camps mix four tent patterns with summer and winter finishes, different supplies and groups of spectators.

The horses have broader shoulders and haunches, narrower nasal bridges, mottled coats and moving forelocks. Riders absorb part of the stride at the torso and neck. These are procedural movements on the existing skeleton. Gear and limbs can still overlap in tight action shots. The trees, tents and crowds reuse base meshes to keep the game portable.

**High** is the default and adds live water reflections and shadows on the hands and equipment. Balanced and Performance use sky reflections. All three settings animate the current, turbulence behind rocks, rider wakes and grass in the wind. The sound of the brook or river grows louder as you approach. Each hoof throws up spray and sends a ripple downstream. On dry ground the same footfalls leave tracks and kick up dust. Snow muffles the hoofbeats.

On the open steppe, watch bands of grass bend and recover as gusts travel diagonally across the trail. In High and Balanced, the wind also lifts flecks of seed husk into the sunlight.

The riders carry matching shield inlays and plumes. Their pennants, capes and horsehair flex as they gallop and turn. Watch the edge of the shield during a close block to see the rival’s saber rebound. The rider’s shoulders, elbows, wrists, hips, knees and ankles move in connected chains. The hands follow the saber and shield. The feet stay in the stirrups until the rider is thrown clear.

**Chinggis khaanii Magtaal — Batzorig Vaanchig** is credited on the title and loading screens. The supplied recording in **assets/festival.mp3** plays with the cheering crowd during the countdown and again on the approach to the summit village. The riding music fades down at both crowds. Adjust **Music** to change the level. In **Settings → Start & finish music**, **Choose audio** replaces the recording locally and **Reset** restores the bundled track. The browser keeps your choice when local storage is available.

**Settings → Rider voices** controls the Mongolian dialogue independently. You, Altan, Saran, Temür and Erdene can speak after a hit, a block or the end of a race. Batu has combat effects and nonverbal pain reactions only. Nearby voices pan with their position. The game spaces out the lines so several riders do not speak at once. The jaw follows the recorded voice in real time during slow motion.

The game uses the loops in **assets/brook.mp3** and **assets/rapids.mp3**. The matching 11.2-second stereo WAV files are in **audio/**. To rebuild those loops from the original Sound recordings, run `python3 audio/loop.py` with FFmpeg available. The script applies an equal-power crossfade and gain adjustment.

High and Balanced add depth-based shading around nearby objects, including the weapon and shield. High takes more depth samples. Worn steel and brass pick up sky reflections. Fine highlights follow the coat of the horse and flowers sway with the longer grass.

The road and hills extend over 300 metres ahead. Distant trees share positions with their detailed trunks and branches. Foliage, grasses and water fade in independently, with a shorter view in Performance mode and stronger haze in storms.

Try **Settings → Graphics → Balanced** or **Performance** if frame rates drop. Performance lowers resolution, reduces vegetation and disables dynamic shadows. The settings panel also offers reduced camera motion, riding tips and separate voice, music and master levels. Preferences and best times are stored locally when the browser allows it. First launch can take longer while textures load and shaders compile.

## Rebuild from source

Install Node.js 22.12 or newer with npm. From the extracted folder run these commands.

```sh
npm ci
npm test
npm run build
```

The build updates **Windhorse-Altai.html** at the top of the folder and writes the same offline game to **dist/Windhorse-Altai.html**. The test suite simulates races at 120 physics steps per second and checks stamina, steering, combat, the width and height of every obstacle, river crossings, spear flight, one-use limits, wound buildup, finishing order and hoof placement through a stride. It checks the rider’s arm and leg lengths, stirrup contact, kick eligibility and evasion, both spear outcomes, voice selection and camera tracking on both sides, near misses, rival falls, skipping, reduced motion, speed recovery and bot responses across 100 identical openings per mode. It checks the terrain in all nine stages and simulates complete runs from the camp and forest. The fall tests include 216 combinations of terrain, speed, strike location and direction. They check contact timing, terrain clearance, pose sampling and how the rider settles.

## Source guide

| File | Contents |
| --- | --- |
| src/game.js | Race rules, physics, combat events, course elevations and terrain |
| src/tactics.js | Bot perception, target selection, attack timing, defence and lane choice by difficulty |
| src/cinema.js | Third-person spear tracking, deflection and landing camera |
| src/duel.js | Automatic combat camera, impact timing, frame interpolation and motion through the finish |
| src/flight.js | Spear flight, melee sweeps and contact with moving shields, riders and horses |
| src/impact.js | Direction, torque and recoil on horseback |
| src/ragdoll.js | Rider release, joint constraints, terrain collisions and sliding |
| src/dollPose.js | Transfers the simulated joint positions to the rider skeleton |
| src/wounds.js | Blood spray and progressive armor stains |
| src/backwaters.js | Moving water in the secondary floodplain channels |
| src/combat.js | Directional saber motion curves and impact recoil |
| src/meadow.js | Slope-aligned grass, seed heads, flowers, gusts and cloud shade |
| src/trail.js | Rendered surface relief and the path of the ruts |
| src/tracks.js | Hoofprints, rings, dust, water spray and powder |
| src/finish.js | Weather response and surface wear on metal, hide, cloth and wood |
| src/streams.js | Channel meshes, foam around rocks, wakes and water reflections |
| src/render.js | First-person camera, lighting, quality presets, particle effects and animation |
| src/sculpt.js | Horse anatomy, including the body, head, neck, hooves and flexible leg meshes |
| src/portrait.js | Individual facial profiles, eyes, blink animation and facial hair |
| src/riders.js | Interactive camera, rider selection and slow-motion gallop |
| src/mount.js | Shared horse and rider poses for drawing and collision checks |
| src/models.js | Mane and tail, riders, articulated falls and first-person arms, tack and weapons |
| src/landing.js | Dust and snow kicked up during a landing |
| src/world.js | Sky, terrain, camp, summit village, and gates |
| src/obstacles.js | Region-specific rocks and fallen wood aligned to the jump locations |
| src/spectators.js | Crowd clothing, clapping, cheering and head movement |
| src/human.js | Rider bones and joint constraints |
| src/tumble.js | Horse collapse, leg folding and sliding pose |
| src/wild.js | Trees, undergrowth, rocks, banks and distance-based rendering |
| src/pass.js | Ground materials, contact shading, reflections, rain, mist, motion blur and colour treatment |
| src/audio.js | Web Audio mixing, crowd cues, music, weather and action sounds |
| src/voices.js and src/voice-cues.json | Reaction selection, timing and clip locations in assets/voices.mp3 |
| audio/voices/pack.py | Rebuild the voice track from local WAV sources in audio/originals/voices using FFmpeg |
| src/crowd.js | Optional local recording selection and storage |
| src/main.js | Keyboard and mouse handling, countdown, HUD, settings, photo export and results |
| src/index.html and src/style.css | Interface, icons and typography |
| assets/SteppeHorse.blend | Editable base horse meshes |
| assets/horse.json, assets/faces.json and assets/wood.json | Baked geometry used at runtime |
| build.cjs | Bundles scripts, fonts, audio and textures into offline HTML |
| src/inspect.js | Optional developer build for exporting simulated race frames |

For a separate frame exporter, run `STILL=1 node build.cjs` in a Mac terminal. Open **dist/Test.html** and call `await exportFrame(1347,1275,920)` in its developer console to get a JPEG data URL for the 1,347 m mark, starting from the forest with race seed 920. The exporter uses the same scene and shaders as the race. It advances the physics with scripted controls and renders a single frame. Time-dependent particle trails and camera motion can differ from a live run.

## Editable 3D assets

The runtime files are included. Blender is only needed to regenerate geometry. From the project folder, use Blender 4.3 on the command line.

```sh
blender -b -P horse.py
blender -b -P woods.py
blender -b -P faces.py
npm run build
```

The first command replaces the base horse scene and horse geometry. The second loads the included glTF scans from **raw/** and writes simplified rock, shrub and grass meshes. The third generates three base face meshes with vertex shading for the roadside crowd. The five mounted faces are modelled separately in **src/portrait.js**. Back up hand edits first. The current horses use the ear meshes from the horse JSON. Their body, head, neck and legs are built in **src/sculpt.js**. **src/models.js** adds the coat, mane, reins, saddle, armor, riders and movement. Edit these files and run the build to change the in-game horses.

## Credits and scope

Three.js, Cinzel, Barlow and Barlow Condensed licenses are embedded in the playable HTML and included in **licenses/**. esbuild is used for packaging. The cover illustration, landscape backdrops, detailed equipment materials and foliage artwork use generated art. The player supplied the recording of **Chinggis khaanii Magtaal — Batzorig Vaanchig**. The five fictional Mongolian rider voices were generated with Sound. The remaining music and sound effects use Sound and procedural Web Audio. Authored track geometry, animated characters, vegetation, scenery, textured foliage planes and distant backdrops are combined in real time. The characters and camp are stylized.

[Muybridge’s gallop study](https://commons.wikimedia.org/wiki/File:Eadweard_Muybridge-Sallie_Gardner_1878.jpg) guided the sequence of hoof contacts and the gathered suspension. [Mongolian winter horse portraits](https://www.toursmongolia.com/mongolia_travel_news/winter-horse-festival-the-equine-photography-tour-and-workshops-in-mongolia) and [rider photography](https://kel12.com/icnc_viaggi/deserto-e-nomadi-dellasia-orientale-2/) informed the facial shapes and surface detail.

The [Altai Tavan Bogd landscape photographs](https://www.go2mongolia.com/product/6772) and [Khoton Lake area stream photograph](https://joinmemongolia.com/altai-tavan-bogd-mountains) guided the terrain and water design. The [Khoton Lake photographs](https://www.steppe-mongolia.com/discover-mongolia/destinations/khoton_lake) informed the shape of the floodplain. The dark outcrops and irregular snow cover draw on [Altai Tavan Bogd pass photographs](https://www.sayattravel.com/altai-tavan-bogd-tour). The game uses its own geometry and shaders. No reference photographs are bundled.

The following Poly Haven assets are used under [CC0](https://polyhaven.com/license), with geometry simplification, resizing, texture conversion and material adjustments for the browser.

- [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
- [Grass Medium 01](https://polyhaven.com/a/grass_medium_01)
- [Shrub 02](https://polyhaven.com/a/shrub_02)
- [Muddy Tracks](https://polyhaven.com/a/muddy_tracks)
- [Gravel Road](https://polyhaven.com/a/gravel_road)
- [Forest Leaves 03](https://polyhaven.com/a/forest_leaves_03)
- [Rock Face 03](https://polyhaven.com/a/rock_face_03)
- [Pine Bark](https://polyhaven.com/a/pine_bark)
- [Snow 03](https://polyhaven.com/a/snow_03)

