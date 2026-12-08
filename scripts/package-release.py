"""Package a source release and an offline-capable static build, excluding research inputs."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import shutil

root = Path(__file__).resolve().parents[1]
output = root / 'output'
output.mkdir(exist_ok=True)
licenses = root / 'dist' / 'licenses'
licenses.mkdir(exist_ok=True)
packages = ['react', 'react-dom', 'scheduler', 'three', 'lucide-react', '@fontsource-variable/dm-sans', '@fontsource/ibm-plex-mono']
for package in packages:
    source = root / 'node_modules' / package / 'LICENSE'
    if not source.exists():
        raise FileNotFoundError(f'Missing dependency notice: {source}')
    shutil.copyfile(source, licenses / (package.replace('/', '-').replace('@', '') + '.txt'))
for name in ['LICENSE', 'THIRD_PARTY_NOTICES.md']:
    shutil.copyfile(root / name, root / 'dist' / name)
(root / 'dist' / 'SERVE.txt').write_text('Cycloid Lab static build\nServe this directory over HTTP, for example: python -m http.server 8000 --bind 127.0.0.1\nThen open http://127.0.0.1:8000. Do not open index.html as a file:// URL.\nThe source archive contains the full model, tests, research notes and npm launcher.\n', encoding='utf-8')

source_items = ['src', 'public', 'docs', 'scripts', 'examples', '.github', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'index.html', '.gitignore', '.gitattributes', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'Start-CycloidLab.cmd', 'CycloidalDrive-master/CycloidalDrive-master']
local_repair_scripts = {
    'scripts/repair-installed-fusion-spline.ts',
    'scripts/regenerate-installed-fusion-spline.ts',
    'scripts/fusion-fit-selection-study.py',
    'scripts/fusion-fit-preflight.py',
    'scripts/fusion-extrusion-check.py',
}


def include_source_file(file):
    """Keep historical exports and user-specific CAD out of source releases."""
    if not file.is_file() or '__pycache__' in file.parts or '.local.' in file.name:
        return False
    relative = file.relative_to(root)
    if relative.parts[0] == 'examples':
        if 'legacy-dxf' in relative.parts or file.suffix.lower() in {'.step', '.stp'}:
            return False
    return True


source_zip = output / 'cycloid-lab-source.zip'
with ZipFile(source_zip, 'w', ZIP_DEFLATED) as archive:
    for item in source_items:
        path = root / item
        files = path.rglob('*') if path.is_dir() else [path]
        for file in files:
            if file.relative_to(root).as_posix() in local_repair_scripts:
                continue  # One-off local repair/QA uses this user's installed design.
            if include_source_file(file):
                archive.write(file, Path('cycloid-lab') / file.relative_to(root))
    validation = output / 'validation.json'
    if validation.exists():
        archive.write(validation, 'cycloid-lab/validation/validation.json')
build_zip = output / 'cycloid-lab-static.zip'
with ZipFile(build_zip, 'w', ZIP_DEFLATED) as archive:
    for file in (root / 'dist').rglob('*'):
        if file.is_file():
            archive.write(file, Path('cycloid-lab-static') / file.relative_to(root / 'dist'))
hashes = []
for file in [source_zip, build_zip]:
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    hashes.append(f'{digest}  {file.name}')
    print(f'{file.name}: {file.stat().st_size:,} bytes; SHA256 {digest}')
(output / 'SHA256SUMS.txt').write_text('\n'.join(hashes) + '\n', encoding='utf-8')
