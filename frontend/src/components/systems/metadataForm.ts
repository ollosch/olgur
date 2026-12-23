export interface MetadataFormValues {
  name: string
  description: string
  cover_image: string
}

export function emptyMetadataFormValues(): MetadataFormValues {
  return { name: '', description: '', cover_image: '' }
}
