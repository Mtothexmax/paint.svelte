// Layer: core (framework-free). gzip / zlib through the platform's
// (De)CompressionStream.

type Bytes = Uint8Array<ArrayBuffer>;

async function pipe(bytes: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> {
	return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** `deflate` is the zlib format (as in TIFF). */
export const compress = (bytes: Bytes, format: 'gzip' | 'deflate') => pipe(bytes, new CompressionStream(format));
export const decompress = (bytes: Bytes, format: 'gzip' | 'deflate') => pipe(bytes, new DecompressionStream(format));
