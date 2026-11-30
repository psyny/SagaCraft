Weather should have better integration with map layers, both local and world map.

Leats improve weather.

On EFX Editor should be its own tab, like Enviroments and Frog Presets.
Local and world map weather types are different sub categories.

You will need to create new effects for local weather (based on current world weather), but with some differences:
- The local map perspective is entirely top down.  So while the falling effect should stay how it is, the collision efect should be different (its currently colloding in oblique, works for world map, doesnt from local map)

Both on world and local map, two layers of effects shuld confgurable:
Layer 1: On map heigh
Layer 2: above map height

Reason: mist, for example, can appear among the trees. so tree heig can effect them. Most local map weather  will have a mi of layer 1 and layer 2, while most of world map will stay on layer 2 as it is now.

No matter the layer of the effect, the collision effects should take into considation the kind of object it collied. To give the impression of the weather being integrated. Like raining dropping: if it hit (or feature objects), the collision effect of dropling is like sprinckles. If it hit liquid terrain, the weave is onw kind, other terrain types, the collision waves are different. This will help improve the notion of distance.

grid improvements:

On top and over the terrain should be two tabs of grid configuration.
Reason: we can have a more complete grid on the terrain, and ontop a more subtle grid.

So we will have a grid configuratio nfor "On top of map" and another for "o ntop of terrain"

Be careful with their shaders and effects so their colors  dont sum up or anything, meaning the "on top of map" grid will only show on pixels where "on top of terrain" doesnt.