export class AssetError extends Error {
  override readonly name = 'AssetError'
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
  }
}
