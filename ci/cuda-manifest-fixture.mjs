export function gpuManifest(platform) {
  const suffix = platform.startsWith('win32') ? '.exe' : '';
  const engines = [['whisper', `myserver-ggml${suffix}`], ['sensevoice', `myserver-sv${suffix}`], ['qwen3-gguf', `qwen3/reader-qwen3-asr${suffix}`]].map(([name, binary]) => ({ name, binary, sha256: 'a'.repeat(64) }));
  const libs = platform.startsWith('win32') ? ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll'] : ['libcudart.so.12', 'libcublas.so.12', 'libcublasLt.so.12'];
  const runtimeFiles = ['', 'qwen3/'].flatMap(dir => [...libs, ...['cuda_nvcc', 'cuda_cudart', 'cuda_cccl', 'libcublas'].map(c => `LICENSE.cuda.${c}.LICENSE`)].map(name => ({ path: dir + name, sha256: 'b'.repeat(64) })));
  return { asrAcceleration: { schemaVersion: 1, backend: 'cuda', toolkit: '12.8.1', architectures: '61-real;89-real;120a-real', engines, runtimeFiles },
    bundleFiles: [...engines.map(e => ({ path: e.binary, sha256: e.sha256 })), ...runtimeFiles].map(f => ({ ...f, path: `resources/resources/bin/${platform}/${f.path}` })) };
}
