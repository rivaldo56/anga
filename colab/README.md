# Anga Colab GPU worker

This folder is the user-operated GPU execution package for AI Reel Director. It
does not create a persistent service or bypass Colab lifecycle limits.

1. Select a T4 GPU in Colab.
2. Mount Drive in the notebook.
3. Upload `anga_reel_worker.py`, `requirements.txt`, and a Reel Director
   production manifest.
4. Install `requirements.txt`, run `--preflight-only`, then run the manifest.
5. Outputs and `checkpoint.json` are written beneath
   `MyDrive/AngaReels/<project_id>`. Re-running the command skips valid completed
   clips.

The default AnimateDiff model IDs are configurable with
`ANGA_ANIMATEDIFF_BASE_MODEL` and `ANGA_ANIMATEDIFF_MOTION_ADAPTER`. Model-card
licences must be reviewed for the intended school/commercial use before
production. Free software and downloadable weights do not imply free Colab GPU
availability.

The Colab CLI can run the same package once it has been authorized locally:

```bash
colab new -s anga-reels --gpu T4
colab install -s anga-reels -r colab/requirements.txt
colab upload -s anga-reels colab/anga_reel_worker.py /content/anga_reel_worker.py
colab upload -s anga-reels manifest.json /content/manifest.json
printf '%s\n' 'import subprocess, sys; subprocess.run([sys.executable, "/content/anga_reel_worker.py", "/content/manifest.json", "--output-root", "/content/drive/MyDrive/AngaReels"], check=True)' | colab exec -s anga-reels
```

Do not put tokens or credentials in the manifest, notebook, or command history.
