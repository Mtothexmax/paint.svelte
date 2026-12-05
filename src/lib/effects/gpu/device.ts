// Layer: effects/gpu. The shared WebGPU device of the compute-shader effects
// (Content-Aware Fill, BM3D) plus small helpers. Any failure throws; callers
// fall back to their CPU worker.

let devicePromise: Promise<GPUDevice> | null = null;

export async function getDevice(): Promise<GPUDevice> {
	if (devicePromise) return devicePromise;
	devicePromise = (async () => {
		if (typeof navigator === 'undefined' || !navigator.gpu) throw new Error('WebGPU unavailable');
		const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
		if (!adapter) throw new Error('No WebGPU adapter');
		const device = await adapter.requestDevice({
			requiredLimits: {
				maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
				maxBufferSize: adapter.limits.maxBufferSize,
				maxStorageBuffersPerShaderStage: Math.min(8, adapter.limits.maxStorageBuffersPerShaderStage)
			}
		});
		device.lost.then(() => {
			devicePromise = null; // next run gets a fresh device
		});
		return device;
	})();
	devicePromise.catch(() => (devicePromise = null));
	return devicePromise;
}

export function webGpuAvailable(): boolean {
	return typeof navigator !== 'undefined' && !!navigator.gpu;
}

export function abortError(): Error {
	return new DOMException('Aborted', 'AbortError');
}

export async function readBuffer(device: GPUDevice, src: GPUBuffer, size: number): Promise<ArrayBuffer> {
	const staging = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
	const enc = device.createCommandEncoder();
	enc.copyBufferToBuffer(src, 0, staging, 0, size);
	device.queue.submit([enc.finish()]);
	await staging.mapAsync(GPUMapMode.READ);
	const out = staging.getMappedRange().slice(0);
	staging.unmap();
	staging.destroy();
	return out;
}

