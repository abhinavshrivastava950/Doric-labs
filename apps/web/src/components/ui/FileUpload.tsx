import { useCallback, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, FileImage, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface FileUploadProps {
  onFileSelect: (file: File) => void
  isLoading?: boolean
  accept?: Record<string, string[]>
}

export function FileUpload({
  onFileSelect,
  isLoading = false,
  accept = {
    'image/*': ['.png', '.jpg', '.jpeg', '.webp'],
  },
}: FileUploadProps) {
  const [preview, setPreview] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const file = acceptedFiles[0]
      if (file) {
        setFileName(file.name)
        const reader = new FileReader()
        reader.onload = () => {
          setPreview(reader.result as string)
        }
        reader.readAsDataURL(file)
        onFileSelect(file)
      }
    },
    [onFileSelect],
  )

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept,
    multiple: false,
    disabled: isLoading,
  })

  const clearPreview = (e: React.MouseEvent) => {
    e.stopPropagation()
    setPreview(null)
    setFileName(null)
  }

  return (
    <div
      {...getRootProps({ role: 'button', 'aria-label': 'Choose floor plan' })}
      className={cn(
        'dropzone relative',
        isDragActive && 'dropzone-active',
        isLoading && 'opacity-50 cursor-not-allowed',
      )}
    >
      <input {...getInputProps()} />

      {preview ? (
        <div className="relative">
          <img src={preview} alt="Preview" className="max-h-64 mx-auto rounded-lg shadow-md" />
          <button
            aria-label="Clear preview"
            onClick={clearPreview}
            className="absolute top-2 right-2 p-1 bg-destructive text-destructive-foreground rounded-full hover:bg-destructive/90"
          >
            <X className="w-4 h-4" />
          </button>
          <p className="mt-3 text-sm text-muted-foreground">{fileName}</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5">
          {isDragActive ? (
            <FileImage size={38} strokeWidth={1.2} />
          ) : (
            <Upload size={38} strokeWidth={1.2} />
          )}
          <p>
            {isDragActive ? (
              'Drop your plan here'
            ) : (
              <>
                Drag your plan here or <span className="underline">browse files</span>
              </>
            )}
          </p>
          <span className="notation">PNG &nbsp; / &nbsp; JPG &nbsp; / &nbsp; WebP</span>
        </div>
      )}
    </div>
  )
}
