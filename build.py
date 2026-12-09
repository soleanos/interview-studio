#!/usr/bin/env python3
"""Build ONLY publishable files; passphrase never written to disk or source."""
import base64, getpass, json, os, re, shutil, tempfile
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
ROOT=Path(__file__).resolve().parent
ROUNDS=600_000
AAD=b'interview-studio/payload/v2'
def b64(b):return base64.b64encode(b).decode('ascii')
def build(password, destination=ROOT/'dist'):
    if len(password)<20:raise ValueError('Utilise une phrase de passe longue (20 caractères minimum, idéalement 5 à 6 mots aléatoires).')
    body=re.search(r'<body>(.*?)</body>',(ROOT/'index.html').read_text(encoding='utf-8'),re.S).group(1)
    body=re.sub(r'<script\b[^>]*>.*?</script>','',body,flags=re.S)
    scripts=[(ROOT/p).read_text(encoding='utf-8') for p in ['assets/questions.js','docs/exercises.js','assets/corrections.js','assets/app.js']]
    plain=json.dumps({'body':body,'scripts':scripts},ensure_ascii=False).encode()
    salt,iv=os.urandom(16),os.urandom(12)
    key=PBKDF2HMAC(algorithm=hashes.SHA256(),length=32,salt=salt,iterations=ROUNDS).derive(password.encode())
    encrypted=AESGCM(key).encrypt(iv,plain,AAD)
    destination=Path(destination).resolve()
    if destination.exists() and not (destination/'.studio-build').is_file():raise ValueError('Destination existante non reconnue. Choisis un dossier dist/ vide ou généré par ce script.')
    destination.mkdir(parents=True,exist_ok=True)
    # Do not publish private sources, even when replacing a previous build.
    allowed=['index.html','exercise.html','exercises.js','candidate.js','style.css','recruiter.html','unlock.js','.nojekyll']
    with tempfile.TemporaryDirectory(dir=destination.parent) as temp:
        stage=Path(temp)
        for name in allowed:shutil.copy2(ROOT/'docs'/name,stage/name)
        (stage/'recruiter.enc.json').write_text(json.dumps({'version':2,'iterations':ROUNDS,'salt':b64(salt),'iv':b64(iv),'data':b64(encrypted)},separators=(',',':')),encoding='utf-8')
        (stage/'.studio-build').touch()
        for old in destination.iterdir():
            if old.name=='.git':raise ValueError('Ne génère pas dans un dépôt Git directement. Copie ensuite les fichiers publics.')
        for old in destination.iterdir():
            if old.is_dir():shutil.rmtree(old)
            else:old.unlink()
        for item in stage.iterdir():shutil.copy2(item,destination/item.name)
    return destination
if __name__=='__main__':
    print('Interview Studio / Génération du site public chiffré')
    p=getpass.getpass('Phrase de passe (20 caractères minimum) : ')
    if p!=getpass.getpass('Confirme la phrase de passe : '):raise SystemExit('Les phrases de passe diffèrent.')
    try:out=build(p)
    except ValueError as e:raise SystemExit(str(e))
    print(f'Site prêt : {out}\nPublie uniquement les fichiers contenus dans dist/.')
