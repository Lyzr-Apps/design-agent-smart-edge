'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Palette, Sparkles, Send, Loader2, Download,
  Plus, Copy, Search, X, Trash2,
  ExternalLink, Layers, MessageSquare, ArrowLeft,
  Check, Info
} from 'lucide-react'

// --- Constants ---
const AGENT_ID = '6989c9e54fcb5fefe2c5848a'
const AGENT_NAME = 'Creative Design Agent'

const DESIGN_TYPES = ['Social Post', 'Banner', 'Thumbnail', 'Ad Creative']
const REFINEMENT_CHIPS = ['Adjust Colors', 'Resize', 'Add Text', 'Change Style']
const SUGGESTED_PROMPTS = [
  'A modern tech startup logo with gradient colors',
  'Instagram post for a summer fashion sale, vibrant and trendy',
  'YouTube thumbnail for a cooking channel featuring pasta',
  'Facebook ad banner for a fitness app launch',
]

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'Create a vibrant Instagram post for a summer coffee promotion with tropical vibes',
    timestamp: new Date(Date.now() - 300000),
  },
  {
    id: 'sample-2',
    role: 'assistant',
    content: 'I have created a vibrant summer coffee promotion design featuring tropical elements like palm leaves, hibiscus flowers, and a refreshing iced coffee in the center. The color palette uses warm coral, teal, and golden yellow tones to evoke that perfect summer feeling.',
    imageUrls: ['https://placehold.co/800x800/7c3aed/ffffff?text=Summer+Coffee+Promo'],
    timestamp: new Date(Date.now() - 290000),
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'Now make a matching banner version for the website header',
    timestamp: new Date(Date.now() - 200000),
  },
  {
    id: 'sample-4',
    role: 'assistant',
    content: 'Here is a wide banner version optimized for website headers. I kept the same tropical theme and color palette but adjusted the composition for the landscape format. The key visual elements are spread horizontally for better impact at wider aspect ratios.',
    imageUrls: ['https://placehold.co/1200x400/7c3aed/ffffff?text=Website+Banner'],
    timestamp: new Date(Date.now() - 190000),
  },
]

const SAMPLE_DESIGNS: SavedDesign[] = [
  {
    id: 'saved-1',
    prompt: 'Minimalist logo for a sustainable fashion brand',
    description: 'A clean, minimal logo featuring an abstract leaf shape combined with elegant typography.',
    imageUrls: ['https://placehold.co/600x600/a855f7/ffffff?text=Fashion+Logo'],
    createdAt: new Date(Date.now() - 86400000),
  },
  {
    id: 'saved-2',
    prompt: 'YouTube thumbnail for a tech review channel',
    description: 'Eye-catching thumbnail with bold text overlay and a dynamic tech gadget composition.',
    imageUrls: ['https://placehold.co/1280x720/7c3aed/ffffff?text=Tech+Review'],
    createdAt: new Date(Date.now() - 172800000),
  },
  {
    id: 'saved-3',
    prompt: 'Facebook ad for a mobile gaming app launch',
    description: 'Exciting ad creative with game characters and a strong call-to-action button.',
    imageUrls: ['https://placehold.co/1080x1080/6d28d9/ffffff?text=Game+Ad'],
    createdAt: new Date(Date.now() - 259200000),
  },
]

// --- Interfaces ---
interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  imageUrls?: string[]
  timestamp: Date
}

interface SavedDesign {
  id: string
  prompt: string
  description: string
  imageUrls: string[]
  createdAt: Date
}

// --- Helper Functions ---
function extractImageUrls(result: any): string[] {
  const urls: string[] = []
  if (result?.raw_response) {
    const urlRegex = /https?:\/\/[^\s"'<>\])+]+\.(?:png|jpg|jpeg|webp|gif|svg|bmp)/gi
    const matches = result.raw_response.match(urlRegex)
    if (Array.isArray(matches)) urls.push(...matches)
  }
  const moduleOutputs = result?.response?.result?.module_outputs
  if (Array.isArray(moduleOutputs)) {
    moduleOutputs.forEach((output: any) => {
      if (output?.artifact_files && Array.isArray(output.artifact_files)) {
        output.artifact_files.forEach((f: any) => {
          if (typeof f === 'string') urls.push(f)
          else if (f?.url) urls.push(f.url)
        })
      }
    })
  }
  const modOuts2 = result?.response?.module_outputs
  if (modOuts2?.artifact_files && Array.isArray(modOuts2.artifact_files)) {
    modOuts2.artifact_files.forEach((f: any) => {
      if (typeof f === 'string') urls.push(f)
      else if (f?.url) urls.push(f.url)
    })
  }
  const r = result?.response?.result || {}
  if (r?.image_url) urls.push(r.image_url)
  if (r?.image) urls.push(r.image)
  if (Array.isArray(r?.images)) urls.push(...r.images)
  if (r?.url) urls.push(r.url)
  // Also check response-level fields
  const resp = result?.response || {}
  if (resp?.image_url) urls.push(resp.image_url)
  if (resp?.response) {
    const respUrlRegex = /https?:\/\/[^\s"'<>\])+]+\.(?:png|jpg|jpeg|webp|gif|svg|bmp)/gi
    const respMatches = String(resp.response).match(respUrlRegex)
    if (Array.isArray(respMatches)) urls.push(...respMatches)
  }
  return [...new Set(urls)]
}

function extractTextResponse(result: any): string {
  if (result?.response?.response) {
    const text = String(result.response.response).replace(/https?:\/\/[^\s"'<>]+/g, '').trim()
    if (text) return text
  }
  if (result?.response?.message) return result.response.message
  if (result?.response?.result?.text) return result.response.result.text
  if (result?.response?.result?.response) return result.response.result.response
  if (result?.response?.result?.message) return result.response.result.message
  if (result?.raw_response) {
    const text = result.raw_response.replace(/https?:\/\/[^\s"'<>]+/g, '').trim()
    if (text) return text
  }
  return 'Design generated successfully'
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDate(date: Date): string {
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

// --- Sub-Components ---

function DesignTypeChips({ selected, onSelect }: { selected: string | null; onSelect: (t: string | null) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {DESIGN_TYPES.map((type) => (
        <button
          key={type}
          onClick={() => onSelect(selected === type ? null : type)}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${selected === type ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary text-secondary-foreground border-border hover:bg-muted'}`}
        >
          {type}
        </button>
      ))}
    </div>
  )
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div className={`max-w-[85%] ${isUser ? 'order-1' : 'order-1'}`}>
        <div className={`rounded-2xl px-4 py-3 ${isUser ? 'bg-primary text-primary-foreground rounded-br-md' : 'bg-card border rounded-bl-md'}`}>
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
        </div>
        <p className={`text-[10px] mt-1 text-muted-foreground ${isUser ? 'text-right' : 'text-left'}`}>
          {formatTime(message.timestamp)}
        </p>
      </div>
    </div>
  )
}

function EmptyCanvas() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-8">
      <div className="w-20 h-20 rounded-full bg-secondary flex items-center justify-center mb-6">
        <Palette className="w-10 h-10 text-primary" />
      </div>
      <h3 className="text-xl font-bold tracking-tight mb-2">Your designs will appear here</h3>
      <p className="text-muted-foreground text-sm mb-8 max-w-md">
        Describe your design vision in the chat and the AI will generate it for you. Try one of the prompts below to get started.
      </p>
      <div className="grid gap-3 w-full max-w-md">
        {SUGGESTED_PROMPTS.map((prompt, i) => (
          <button
            key={i}
            className="text-left p-3 rounded-xl border bg-card hover:bg-secondary transition-colors text-sm text-foreground"
            disabled
          >
            <span className="text-muted-foreground mr-2">
              <Sparkles className="w-3.5 h-3.5 inline-block mr-1.5" />
            </span>
            {prompt}
          </button>
        ))}
      </div>
    </div>
  )
}

function DesignCanvas({
  currentDesign,
  onDownload,
  onSave,
  onCopyPrompt,
  onNewDesign,
  onRefine,
  isSaved,
  copiedPrompt,
}: {
  currentDesign: { prompt: string; description: string; imageUrls: string[] }
  onDownload: (url: string) => void
  onSave: () => void
  onCopyPrompt: () => void
  onNewDesign: () => void
  onRefine: (text: string) => void
  isSaved: boolean
  copiedPrompt: boolean
}) {
  const [imgError, setImgError] = useState(false)
  const imageUrl = Array.isArray(currentDesign.imageUrls) && currentDesign.imageUrls.length > 0 ? currentDesign.imageUrls[0] : null

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
        {imageUrl && !imgError ? (
          <div className="relative group">
            <img
              src={imageUrl}
              alt={currentDesign.description || 'Generated design'}
              className="max-w-full max-h-[60vh] rounded-xl shadow-lg object-contain"
              crossOrigin="anonymous"
              onError={() => setImgError(true)}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center p-8">
            <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
              <Layers className="w-8 h-8 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground max-w-sm">
              {currentDesign.description || 'Design generated but no image preview available.'}
            </p>
          </div>
        )}
      </div>

      {currentDesign.description && (
        <div className="px-6 pb-3">
          <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{currentDesign.description}</p>
        </div>
      )}

      <div className="px-6 pb-4">
        <div className="flex flex-wrap gap-2 mb-4">
          {imageUrl && (
            <Button variant="outline" size="sm" onClick={() => onDownload(imageUrl)} className="gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Download
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onSave} className="gap-1.5" disabled={isSaved}>
            {isSaved ? <Check className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
            {isSaved ? 'Saved' : 'Save to Library'}
          </Button>
          <Button variant="outline" size="sm" onClick={onNewDesign} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            New Design
          </Button>
          <Button variant="outline" size="sm" onClick={onCopyPrompt} className="gap-1.5">
            {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedPrompt ? 'Copied' : 'Copy Prompt'}
          </Button>
        </div>

        <Separator className="mb-3" />
        <p className="text-xs text-muted-foreground mb-2 font-semibold">Iterate on this design:</p>
        <div className="flex flex-wrap gap-2">
          {REFINEMENT_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => onRefine(chip)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold border border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground transition-all"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function AssetLibrary({
  designs,
  searchQuery,
  onSearchChange,
  onDelete,
  onOpenInStudio,
  onDownload,
}: {
  designs: SavedDesign[]
  searchQuery: string
  onSearchChange: (q: string) => void
  onDelete: (id: string) => void
  onOpenInStudio: (design: SavedDesign) => void
  onDownload: (url: string) => void
}) {
  const filtered = designs.filter((d) =>
    d.prompt.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search saved designs..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-10"
            />
            {searchQuery && (
              <button onClick={() => onSearchChange('')} className="absolute right-3 top-1/2 -translate-y-1/2">
                <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>
          <Badge variant="secondary" className="text-xs">
            {filtered.length} design{filtered.length !== 1 ? 's' : ''}
          </Badge>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
              <Layers className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="font-bold text-lg mb-1">
              {designs.length === 0 ? 'No saved designs yet' : 'No matching designs'}
            </h3>
            <p className="text-sm text-muted-foreground max-w-sm">
              {designs.length === 0
                ? 'Create your first design in the Studio and save it to build your library!'
                : 'Try a different search term.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((design) => {
              const imgUrl = Array.isArray(design.imageUrls) && design.imageUrls.length > 0 ? design.imageUrls[0] : null
              return (
                <Card key={design.id} className="overflow-hidden shadow-md hover:shadow-lg transition-shadow">
                  <div className="aspect-square bg-secondary relative overflow-hidden">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={design.prompt}
                        className="w-full h-full object-cover"
                        crossOrigin="anonymous"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Palette className="w-12 h-12 text-muted-foreground/30" />
                      </div>
                    )}
                  </div>
                  <CardContent className="p-4">
                    <p className="text-sm font-semibold line-clamp-2 mb-1">{design.prompt}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(design.createdAt)}</p>
                  </CardContent>
                  <CardFooter className="px-4 pb-4 pt-0 gap-2">
                    <Button variant="outline" size="sm" className="flex-1 gap-1 text-xs" onClick={() => onOpenInStudio(design)}>
                      <ArrowLeft className="w-3 h-3" />
                      Open in Studio
                    </Button>
                    {imgUrl && (
                      <Button variant="outline" size="sm" className="gap-1 text-xs" onClick={() => onDownload(imgUrl)}>
                        <Download className="w-3 h-3" />
                      </Button>
                    )}
                    <Button variant="outline" size="sm" className="gap-1 text-xs text-destructive hover:bg-destructive hover:text-destructive-foreground" onClick={() => onDelete(design.id)}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </CardFooter>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function AgentInfoCard({ activeAgentId, isGenerating }: { activeAgentId: string | null; isGenerating: boolean }) {
  return (
    <div className="border-t bg-card px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isGenerating ? 'bg-yellow-500 animate-pulse' : 'bg-green-500'}`} />
          <span className="text-xs font-semibold">{AGENT_NAME}</span>
        </div>
        <span className="text-[10px] text-muted-foreground">Image Generation</span>
        {isGenerating && (
          <Badge variant="secondary" className="text-[10px] py-0 px-1.5 ml-auto">
            <Loader2 className="w-2.5 h-2.5 animate-spin mr-1" />
            Generating
          </Badge>
        )}
      </div>
    </div>
  )
}

// --- Main Component ---

export default function Home() {
  const [activeView, setActiveView] = useState<'studio' | 'library'>('studio')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [savedDesigns, setSavedDesigns] = useState<SavedDesign[]>([])
  const [currentDesign, setCurrentDesign] = useState<{ prompt: string; description: string; imageUrls: string[] } | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [selectedType, setSelectedType] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [sessionId] = useState(() => `design-${Date.now()}`)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showSampleData, setShowSampleData] = useState(false)

  const chatEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const displayMessages = showSampleData && messages.length === 0 ? SAMPLE_MESSAGES : messages
  const displayDesigns = showSampleData && savedDesigns.length === 0 ? SAMPLE_DESIGNS : savedDesigns
  const displayCurrentDesign = showSampleData && !currentDesign && messages.length === 0
    ? { prompt: SAMPLE_MESSAGES[0]?.content || '', description: SAMPLE_MESSAGES[1]?.content || '', imageUrls: SAMPLE_MESSAGES[1]?.imageUrls || [] }
    : currentDesign

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages])

  const handleDownload = useCallback((url: string) => {
    const link = document.createElement('a')
    link.href = url
    link.download = `design-${Date.now()}.png`
    link.target = '_blank'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }, [])

  const handleCopyPrompt = useCallback(async () => {
    const prompt = displayCurrentDesign?.prompt || ''
    if (prompt) {
      await copyToClipboard(prompt)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2000)
    }
  }, [displayCurrentDesign])

  const handleSaveToLibrary = useCallback(() => {
    if (!currentDesign) return
    const newDesign: SavedDesign = {
      id: `saved-${Date.now()}`,
      prompt: currentDesign.prompt,
      description: currentDesign.description,
      imageUrls: currentDesign.imageUrls,
      createdAt: new Date(),
    }
    setSavedDesigns((prev) => [newDesign, ...prev])
    setIsSaved(true)
  }, [currentDesign])

  const handleNewDesign = useCallback(() => {
    setCurrentDesign(null)
    setIsSaved(false)
    setErrorMessage(null)
  }, [])

  const handleOpenInStudio = useCallback((design: SavedDesign) => {
    setCurrentDesign({
      prompt: design.prompt,
      description: design.description,
      imageUrls: design.imageUrls,
    })
    setActiveView('studio')
    setIsSaved(true)
  }, [])

  const handleDeleteDesign = useCallback((id: string) => {
    setSavedDesigns((prev) => prev.filter((d) => d.id !== id))
  }, [])

  const handleRefine = useCallback((refinement: string) => {
    const prompt = currentDesign?.prompt || ''
    setInputValue(`${refinement}: ${prompt}`)
    textareaRef.current?.focus()
  }, [currentDesign])

  const handleSubmit = useCallback(async () => {
    const trimmed = inputValue.trim()
    if (!trimmed || isGenerating) return

    const fullPrompt = selectedType ? `[${selectedType}] ${trimmed}` : trimmed

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: fullPrompt,
      timestamp: new Date(),
    }
    setMessages((prev) => [...prev, userMessage])
    setInputValue('')
    setIsGenerating(true)
    setActiveAgentId(AGENT_ID)
    setErrorMessage(null)
    setIsSaved(false)

    try {
      const result = await callAIAgent(fullPrompt, AGENT_ID, {
        session_id: sessionId,
        user_id: 'design-studio-user',
      })

      if (result?.success) {
        const imageUrls = extractImageUrls(result)
        const textResp = extractTextResponse(result)

        const assistantMessage: ChatMessage = {
          id: `msg-${Date.now()}-resp`,
          role: 'assistant',
          content: textResp,
          imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, assistantMessage])
        setCurrentDesign({
          prompt: fullPrompt,
          description: textResp,
          imageUrls,
        })
      } else {
        const errMsg = result?.error || result?.response?.message || 'Something went wrong. Please try again.'
        setErrorMessage(errMsg)
        const errAssistant: ChatMessage = {
          id: `msg-${Date.now()}-err`,
          role: 'assistant',
          content: `Error: ${errMsg}`,
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, errAssistant])
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Network error occurred.'
      setErrorMessage(errMsg)
      const errAssistant: ChatMessage = {
        id: `msg-${Date.now()}-err`,
        role: 'assistant',
        content: `Error: ${errMsg}`,
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errAssistant])
    } finally {
      setIsGenerating(false)
      setActiveAgentId(null)
    }
  }, [inputValue, isGenerating, selectedType, sessionId])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSubmit()
      }
    },
    [handleSubmit]
  )

  const handleSuggestedPrompt = useCallback((prompt: string) => {
    setInputValue(prompt)
    textareaRef.current?.focus()
  }, [])

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="bg-card border-b px-4 lg:px-6 h-14 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Palette className="w-4.5 h-4.5 text-primary-foreground" />
          </div>
          <h1 className="text-lg font-bold tracking-tight">Graphic Design Studio</h1>
        </div>

        <div className="flex items-center gap-4">
          {/* Navigation Tabs */}
          <div className="flex bg-secondary rounded-lg p-0.5">
            <button
              onClick={() => setActiveView('studio')}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-all ${activeView === 'studio' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <MessageSquare className="w-3.5 h-3.5 inline-block mr-1.5" />
              Studio
            </button>
            <button
              onClick={() => setActiveView('library')}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-all ${activeView === 'library' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Layers className="w-3.5 h-3.5 inline-block mr-1.5" />
              Asset Library
              {(showSampleData && savedDesigns.length === 0 ? SAMPLE_DESIGNS.length : savedDesigns.length) > 0 && (
                <Badge variant="secondary" className="ml-1.5 text-[10px] py-0 px-1.5">
                  {showSampleData && savedDesigns.length === 0 ? SAMPLE_DESIGNS.length : savedDesigns.length}
                </Badge>
              )}
            </button>
          </div>

          {/* Sample Data Toggle */}
          <div className="flex items-center gap-2">
            <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
            <Switch
              id="sample-toggle"
              checked={showSampleData}
              onCheckedChange={setShowSampleData}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      {activeView === 'studio' ? (
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Panel - Chat (40%) */}
          <div className="w-full lg:w-[40%] flex flex-col border-r bg-background h-1/2 lg:h-auto">
            {/* Chat Messages */}
            <ScrollArea className="flex-1 p-4">
              <div className="space-y-1">
                {displayMessages.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                    <Sparkles className="w-8 h-8 text-primary/50 mb-3" />
                    <p className="text-sm font-semibold mb-1">Start designing</p>
                    <p className="text-xs text-muted-foreground max-w-xs">
                      Describe your design vision below and the AI will generate it. Select a design type for best results.
                    </p>
                  </div>
                )}
                {displayMessages.map((msg) => (
                  <ChatBubble key={msg.id} message={msg} />
                ))}
                {isGenerating && (
                  <div className="flex justify-start mb-4">
                    <div className="bg-card border rounded-2xl rounded-bl-md px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        <span className="text-sm text-muted-foreground">Generating your design...</span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Error message */}
            {errorMessage && (
              <div className="mx-4 mb-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2">
                <Info className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-xs text-destructive">{errorMessage}</p>
                <button onClick={() => setErrorMessage(null)} className="ml-auto shrink-0">
                  <X className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
            )}

            {/* Input Area */}
            <div className="border-t p-4 space-y-3 bg-card">
              <DesignTypeChips selected={selectedType} onSelect={setSelectedType} />
              <div className="flex gap-2">
                <Textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Describe your design vision..."
                  className="flex-1 resize-none min-h-[52px] max-h-[120px]"
                  rows={2}
                  disabled={isGenerating}
                />
                <Button
                  onClick={handleSubmit}
                  disabled={isGenerating || !inputValue.trim()}
                  className="self-end gap-1.5 px-4"
                >
                  {isGenerating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  Generate
                </Button>
              </div>
            </div>

            {/* Agent Info */}
            <AgentInfoCard activeAgentId={activeAgentId} isGenerating={isGenerating} />
          </div>

          {/* Right Panel - Canvas (60%) */}
          <div className="w-full lg:w-[60%] flex flex-col bg-gradient-to-br from-secondary to-muted h-1/2 lg:h-auto overflow-auto">
            {displayCurrentDesign ? (
              <DesignCanvas
                currentDesign={displayCurrentDesign}
                onDownload={handleDownload}
                onSave={handleSaveToLibrary}
                onCopyPrompt={handleCopyPrompt}
                onNewDesign={handleNewDesign}
                onRefine={handleRefine}
                isSaved={isSaved}
                copiedPrompt={copiedPrompt}
              />
            ) : (
              <EmptyCanvas />
            )}

            {/* Suggested Prompts in Canvas when no design */}
            {!displayCurrentDesign && (
              <div className="px-6 pb-6">
                <p className="text-xs font-semibold text-muted-foreground mb-3">Quick start -- click to use:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SUGGESTED_PROMPTS.map((prompt, i) => (
                    <button
                      key={i}
                      onClick={() => handleSuggestedPrompt(prompt)}
                      className="text-left p-3 rounded-xl border bg-card/80 hover:bg-card transition-colors text-xs text-foreground flex items-start gap-2"
                    >
                      <Sparkles className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Asset Library View */
        <AssetLibrary
          designs={displayDesigns}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onDelete={handleDeleteDesign}
          onOpenInStudio={handleOpenInStudio}
          onDownload={handleDownload}
        />
      )}
    </div>
  )
}
