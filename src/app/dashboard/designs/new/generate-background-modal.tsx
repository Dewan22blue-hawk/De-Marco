"use client"

import React, { useState } from 'react'
import { AlertModal, AlertModalContent, AlertModalHeader, AlertModalTitle, AlertModalDescription, AlertModalFooter, AlertModalAction } from '@/components/ui/alert-modal'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Wand2, Loader2 } from 'lucide-react'
import { generateBackgroundImage } from '../actions-ai'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSuccess: (asset: any) => void
  width: number
  height: number
}

export function GenerateBackgroundModal({ isOpen, onClose, onSuccess, width, height }: Props) {
  const [prompt, setPrompt] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)

  const handleGenerate = async () => {
    if (!prompt.trim()) return
    setIsGenerating(true)
    try {
      const asset = await generateBackgroundImage({ prompt, width, height })
      onSuccess(asset)
      onClose()
    } catch (err) {
      console.error(err)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <AlertModal open={isOpen} onOpenChange={onClose}>
      <AlertModalContent>
        <AlertModalHeader>
          <AlertModalTitle>Generate Background with AI</AlertModalTitle>
          <AlertModalDescription>Describe the background you want. FLUX model will generate it for you.</AlertModalDescription>
        </AlertModalHeader>
        <div className="py-4">
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="E.g., Abstract minimalist blue gradient, professional background..."
            rows={4}
          />
        </div>
        <AlertModalFooter>
          <Button variant="ghost" onClick={onClose} disabled={isGenerating}>Cancel</Button>
          <Button onClick={handleGenerate} disabled={isGenerating || !prompt.trim()}>
            {isGenerating ? <><Loader2 className="mr-2 animate-spin" size={16} /> Generating...</> : <><Wand2 className="mr-2" size={16} /> Generate</>}
          </Button>
        </AlertModalFooter>
      </AlertModalContent>
    </AlertModal>
  )
}
