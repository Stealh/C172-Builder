"""Create a self-contained offline copy. Run from the project root."""
import re,base64,json,mimetypes
from pathlib import Path
def enc(b):return base64.b64encode(b).decode()
def module(s):return 'data:text/javascript;base64,'+enc(s.encode())
imports={'three':module(Path('vendor/three.module.min.js').read_text(encoding='utf8')),'three/addons/controls/PointerLockControls.js':module(Path('vendor/PointerLockControls.js').read_text(encoding='utf8'))}
for file in Path('js').glob('*.js'):
 s=file.read_text(encoding='utf8').replace("from './","from 'app/").replace('await fetch(', 'await window.skyhawkAsset(')
 s=s.replace("loader.loadAsync(base + 'tex/' + name + '.jpg')", "loader.loadAsync(window.skyhawkURL(base + 'tex/' + name + '.jpg'))")
 imports['app/'+file.name]=module(s)
assets={}
import sys
local='--local' in sys.argv
names=['skyhawk.bin','skyhawk.json'] if local else [n+'.bin' for n in ('gear_main','gear_nose','fuselage','fin','wing_left','wing_right','fuselage_centre','stabilizer','seat_pilot','seat_copilot')]
for path in [*Path('assets/sounds').glob('*.ogg'),*Path('assets/xplane/tex').glob('*.jpg'),*[Path('assets/xplane/'+name) for name in names+['engine.bin']]]:
 assets[path.as_posix()]=[mimetypes.guess_type(str(path))[0] or 'application/octet-stream',enc(path.read_bytes())]
s=Path('index.html').read_text(encoding='utf8').replace('<link rel="stylesheet" href="js/skyhawk.css">','<style>'+Path('js/skyhawk.css').read_text(encoding='utf8')+'</style>')
s=s[:s.index('<script type="importmap">')]+'''<script>
const packedAssets='''+json.dumps(assets)+''';
window.useLocalMeshes='''+json.dumps(local)+''';window.skyhawkURL=k=>'data:image/jpeg;base64,'+packedAssets[k][1];window.skyhawkAsset=async key=>{
 const [type,data]=packedAssets[key];
 return new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{'Content-Type':type}});
};
</script><script type="importmap">'''+json.dumps({'imports':imports})+'''</script>
<script type="module">import('app/main.js').catch(e=>{document.querySelector('.tag').textContent='Startup failed: '+e.message.slice(0,160);console.error(e)})</script></body></html>'''
s=s.replace('</head>', '<!-- Three.js r160\n'+Path('vendor/LICENSE').read_text(encoding='utf8')+'-->\n</head>')
Path('Skyhawk.html').write_text(s,encoding='utf8')


