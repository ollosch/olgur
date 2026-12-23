export interface MetadataFormValues {
  name: string
  description: string
  cover_image: string
}

/** Screen-specific copy and test-hook prefix for the shared metadata edit form. */
export interface MetadataFormConfig {
  title: string
  description: string
  testPrefix: string
  entityName: string
  notFoundMessage: string
  notAllowedMessage: string
  successMessage: string
  errorMessage: string
}

export function emptyMetadataFormValues(): MetadataFormValues {
  return { name: '', description: '', cover_image: '' }
}
