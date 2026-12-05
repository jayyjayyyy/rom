# Ashen Depths

A 3D dungeon crawler for Android with six playable classes.

## Layout

```
Assets/ or src/     game code and scenes (add your project here)
Models/             rigged GLB character and boss models from Meshy (e.g. Iron Warden)
```

## Getting the game into this repo

From the game's project folder on your computer:

```bash
git init
git remote add origin https://github.com/jayyjayyyy/ashen-depths.git
git pull origin main
git add .
git commit -m "Add Ashen Depths project"
git push -u origin main
```

Large binary files (GLB models, textures, audio) are kept out of the diff noise by `.gitattributes`. If any single file is over 100 MB, set up Git LFS (`git lfs install`, then `git lfs track "*.glb"`) before pushing.
