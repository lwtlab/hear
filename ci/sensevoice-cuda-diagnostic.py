"""Finite diagnostic builds only; these are never release candidates."""
import hashlib
import json
import os
import pathlib
import shutil
import subprocess

root = pathlib.Path.cwd()
source = root / 'apps/hear/apps/desktop/vendor/whisper.cpp'
build = pathlib.Path(os.environ['RUNNER_TEMP']) / 'hear-sv-diagnostic-build'
output = pathlib.Path(os.environ['GITHUB_WORKSPACE']) / 'sv-diagnostic'
output.mkdir()
cmake = ['cmake', '-B', str(build), '-S', str(root / 'apps/hear/apps/desktop/scripts/myserver'),
         '-G', 'Ninja', '-DCMAKE_BUILD_TYPE=Release', '-DBUILD_SHARED_LIBS=OFF',
         '-DGGML_CUDA=ON', '-DGGML_CUDA_NO_VMM=ON', '-DCMAKE_CUDA_ARCHITECTURES=89-real',
         '-DGGML_NATIVE=OFF', '-DGGML_OPENMP=OFF', '-DGGML_METAL=OFF',
         '-DCMAKE_C_FLAGS_RELEASE=/O2 /DNDEBUG /MT', '-DCMAKE_CXX_FLAGS_RELEASE=/O2 /DNDEBUG /MT',
         '-DCMAKE_CXX_STANDARD=17', '-DWHISPER_BUILD_TESTS=OFF', '-DWHISPER_BUILD_EXAMPLES=ON']
subprocess.run(cmake, check=True)
files = [source / 'SenseVoice.cpp/sense-voice/csrc' / ('sense-voice-' + name + '.cc')
         for name in ['encoder', 'decoder']]
originals = {p: p.read_text(encoding='utf-8') for p in files}
records = []
for mode in ['baseline', 'fp32']:
    if mode == 'fp32':
        needle = 'if (!ggml_graph_compute_helper(sched, gf, n_threads)) {'
        replacement = '''for (int i = 0; i < ggml_graph_n_nodes(gf); ++i) {
            struct ggml_tensor * node = ggml_graph_node(gf, i);
            if (node->op == GGML_OP_MUL_MAT) ggml_mul_mat_set_prec(node, GGML_PREC_F32);
        }
        ''' + needle
        for path, content in originals.items():
            assert content.count(needle) == 1, str(path)
            path.write_text(content.replace(needle, replacement), encoding='utf-8', newline='\n')
    subprocess.run(['cmake', '--build', str(build), '--target', 'myserver-sv', '-j', '4'], check=True)
    binary = build / 'bin/myserver-sv.exe'
    target = output / ('myserver-sv-' + mode + '.exe')
    shutil.copyfile(binary, target)
    records.append({'mode': mode, 'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
                    'source': os.environ['SOURCE_REF'], 'architecture': '89-real',
                    'diagnosticOnly': True, 'notAReleaseCandidate': True})
for path, content in originals.items():
    path.write_text(content, encoding='utf-8', newline='\n')
(output / 'manifest.json').write_text(json.dumps(records, indent=2) + '\n')
