set -e
R=${1:-2048}
P=/home/claude/bvenv/bin/python
$P build1.py > log_b1.txt 2>&1; $P hp.py > log_hp.txt 2>&1; $P build2.py > log_b2.txt 2>&1
$P bake.py $R > log_bake.txt 2>&1; $P build4.py > log_b4.txt 2>&1
node compress.mjs soldier_raw.glb soldier.glb > log_c.txt 2>&1
cp soldier.glb soldier_def_albedo.webp /home/claude/fps-hd/public/assets/soldiers/
