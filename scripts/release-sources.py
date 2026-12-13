#!/usr/bin/env python3
"""Package corresponding source without runtime data, secrets or build caches."""
import hashlib
import gzip
import os
from pathlib import Path
import tarfile
import tempfile

root = Path(__file__).resolve().parent.parent
folders = {'core', 'server', 'web', 'mcp', 'scripts', 'docs', 'test-fixtures'}
root_files = {
    'Dockerfile', 'package.json', 'package-lock.json', '.dockerignore', 'compose.local.yml', 'README.md', 'CONTRIBUTING.md', 'LICENSE', 'NOTICE',
    'SECURITY.md', 'docker-compose.yml', '.env.example',
    '.gitattributes', '.editorconfig', '.prettierrc.json',
}
excluded_dirs = {'.git', '.gradle', '.kotlin', 'node_modules', 'build', 'dist', 'test-results', 'playwright-report'}
public_docs = {
    'README.md', 'SECURITY.md', 'CONTRIBUTING.md',
    'docs/mcp.md', 'docs/self-hosting.md',
}
excluded_paths = {'data', 'server/data'}
destination = root / 'web/public/source.tar.gz'
destination.parent.mkdir(parents=True, exist_ok=True)

def public_metadata(member: tarfile.TarInfo) -> tarfile.TarInfo:
    member.uid = member.gid = member.mtime = 0
    member.uname = member.gname = ''
    member.mode = 0o755 if member.mode & 0o111 else 0o644
    member.pax_headers = {}
    return member

with tempfile.NamedTemporaryFile(dir=destination.parent, prefix='tvujdoklad-source-', suffix='.tar.gz', delete=False) as temporary:
    temporary_path = Path(temporary.name)
try:
    with (
        temporary_path.open('wb') as raw,
        gzip.GzipFile(fileobj=raw, mode='wb', filename='', mtime=0) as compressed,
        tarfile.open(fileobj=compressed, mode='w', dereference=False) as archive,
    ):
        for directory, dirs, files in os.walk(root):
            relative_dir = Path(directory).relative_to(root)
            dirs[:] = sorted(name for name in dirs if not name.startswith('.') and name not in excluded_dirs and str(relative_dir / name) not in excluded_paths and
                             (relative_dir.parts or name in folders))
            for name in sorted(files):
                path = Path(directory) / name
                relative = path.relative_to(root)
                if path.is_symlink() or (not relative_dir.parts and name not in root_files):
                    continue
                if path.suffix.lower() in {'.md', '.mdx', '.markdown'} and str(relative) not in public_docs:
                    continue
                if str(relative) in excluded_paths or name.startswith('generated-nginx') or '.vault.' in name:
                    continue
                if (name.startswith('.env') and name != '.env.example') or name.endswith(('.sqlite', '.sqlite-wal', '.sqlite-shm', '.db', '.dump', '.log', '.pem', '.key', '.tar.gz', '.sha256', '.vault', '.mcp-lock')):
                    continue
                archive.add(path, arcname=str(relative), recursive=False, filter=public_metadata)
    os.replace(temporary_path, destination)
    destination.chmod(0o644)
    digest = hashlib.sha256(destination.read_bytes()).hexdigest()
    destination.with_suffix('.gz.sha256').write_text(f'{digest}  source.tar.gz\n')
    print(f'Packaged corresponding source: {destination.relative_to(root)} ({destination.stat().st_size} bytes)')
finally:
    temporary_path.unlink(missing_ok=True)
