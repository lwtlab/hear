// Public delivery checks portable manifests only; source and compiler logs stay
// private. Actual GPU inference remains NOT_RUN until physical-host acceptance.
export function requireCudaManifest(manifest, platform) {
  const cuda = manifest.asrAcceleration;
  if (cuda?.schemaVersion !== 1 || cuda.backend !== 'cuda' || cuda.toolkit !== '12.8.1' || !cuda.architectures?.split(';').includes('61-real') || cuda.architectures.split(';').includes('native')) throw Error('CUDA-capable portable ASR candidate required');
  const files = new Map((manifest.bundleFiles ?? []).map(file => [file.path.replaceAll('\\', '/'), file.sha256]));
  const prefix = `resources/resources/bin/${platform}/`;
  const suffix = platform.startsWith('win32') ? '.exe' : '';
  const expected = { whisper: `myserver-ggml${suffix}`, sensevoice: `myserver-sv${suffix}`, 'qwen3-gguf': `qwen3/reader-qwen3-asr${suffix}` };
  if (!Array.isArray(cuda.engines) || cuda.engines.length !== 3 || Object.entries(expected).some(([name, binary]) =>
    cuda.engines.filter(e => e.name === name && e.binary === binary && /^[a-f0-9]{64}$/.test(e.sha256) && files.get(prefix + binary) === e.sha256).length !== 1)) throw Error('CUDA engine inventory does not match packaged binaries');
  const libraries = platform.startsWith('win32') ? ['cudart64_12.dll', 'cublas64_12.dll', 'cublasLt64_12.dll'] : ['libcudart.so.12', 'libcublas.so.12', 'libcublasLt.so.12'];
  if (!Array.isArray(cuda.runtimeFiles) || ['', 'qwen3/'].some(dir => libraries.some(name =>
    !cuda.runtimeFiles.some(file => file.path === dir + name && /^[a-f0-9]{64}$/.test(file.sha256) && files.get(prefix + file.path) === file.sha256)))) throw Error('CUDA dependency closure missing from package');
  for (const dir of ['', 'qwen3/']) for (const component of ['cuda_nvcc', 'cuda_cudart', 'cuda_cccl', 'libcublas']) {
    if (!cuda.runtimeFiles.some(file => file.path.startsWith(`${dir}LICENSE.cuda.${component}.`))) throw Error('CUDA redistribution license missing from package');
  }
  for (const file of cuda.runtimeFiles) {
    if (!/^[a-f0-9]{64}$/.test(file.sha256) || files.get(prefix + file.path) !== file.sha256) throw Error('CUDA runtime/license bytes differ from package');
  }
  return cuda;
}
