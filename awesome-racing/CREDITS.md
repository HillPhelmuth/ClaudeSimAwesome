# Credits

## Models and textures

| Source | Used for | Licence |
|---|---|---|
| [CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), © 2024 Darmstadt Graphics Group GmbH, by Eric Chadwick. Based on Concept Car 004 by Unity Fan (CC0) | The supercar and its detail textures | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh and skeleton | The driver's body, under a suit, gloves, shoes and helmet made for this game | CC0 |
| [Poly Haven](https://polyhaven.com): asphalt_track, worn_asphalt, withered_grass, sparse_grass, dry_ground_01, sandy_gravel, cliff_side, concrete_floor_worn_001, jolcham_oak_bark_01, fabric_leather_02, denim_fabric | Road, ground, rock, concrete, bark, leather and cloth | CC0 |

**Changes made to CarConcept:** logos removed (three textures that contain them are not used), wipers replaced, body narrowed slightly, parts merged into groups that can move or break off, simpler versions added for distance, and its materials replaced with this game's own paint, carbon, glass and dirt shaders. The Khronos and 3D Commerce logos are trademarks of the Khronos Group and do not appear in the game.

The Torvald GT Turbo, all wheels, body kits, engines, bridges, signs and buildings were made for this game with the scripts in `scripts/cars` and `src/render`.

## Places

| Source | Used for | Licence |
|---|---|---|
| [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program), lidar project CA_AZ_FEMA_R9_Lidar_2017_D18, and the 3DEP elevation service | Road surface, terrain, buildings and tree positions at Laguna Seca and Big Sur | US public domain |
| [USDA National Agriculture Imagery Program](https://naip-usdaonline.hub.arcgis.com/), through the USGS National Map | Ground colour | US public domain |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors | Road centrelines and bridge names | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |

This game is not connected to, or approved by, WeatherTech Raceway Laguna Seca, Monterey County, Caltrans or any car maker. All car makers, sponsors and drivers in it are invented.

## Libraries

| Library | Licence |
|---|---|
| [three.js](https://threejs.org) | MIT |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | MIT |
| [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) | MIT |
| [React](https://react.dev) | MIT |

Build tools: [Blender](https://www.blender.org) (GPL, used only to make the models), sharp, laz-perf, geotiff.js, Vite, Vitest and Playwright.

## Sound

Every sound is worked out in code while you play. There are no recordings.
