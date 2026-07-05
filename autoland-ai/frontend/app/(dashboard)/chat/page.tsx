"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Send, Loader2, Info } from "lucide-react"
import api from "@/lib/api"

type Message = {
  role: "user" | "assistant"
  content: string
  sources?: string[]
  iterations?: number
  confidence?: number
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hello! I am the AutoLand AI assistant. Ask me anything about our landscaping services, policies, or knowledge base." }
  ])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return

    const userMessage = input
    setInput("")
    setMessages(prev => [...prev, { role: "user", content: userMessage }])
    setLoading(true)

    try {
      const response = await api.post("/chat/", {
        message: userMessage,
        history: messages.map(m => ({ role: m.role, content: m.content })).slice(-5)
      })
      
      const { message, sources, iterations, confidence } = response.data
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: message,
        sources,
        iterations,
        confidence
      }])
    } catch (err) {
      setMessages(prev => [...prev, { 
        role: "assistant", 
        content: "Sorry, I encountered an error while processing your request." 
      }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">RAG Chat</h1>
        <p className="text-muted-foreground">Deterministic adaptive retrieval interface.</p>
      </div>

      <Card className="flex flex-col flex-1 overflow-hidden border-2">
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="flex items-center gap-2">
            AutoLand AI Agent
            <Badge variant="secondary">Phase 6 Active</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, i) => (
            <div key={i} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
              <div 
                className={`max-w-[80%] rounded-lg p-3 ${
                  msg.role === "user" 
                    ? "bg-primary text-primary-foreground" 
                    : "bg-muted text-foreground"
                }`}
              >
                {msg.content}
              </div>
              
              {/* Metadata for AI responses */}
              {msg.role === "assistant" && msg.iterations !== undefined && (
                <div className="mt-1 flex gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Info className="h-3 w-3" />
                    Iters: {msg.iterations}
                  </span>
                  <span>Conf: {(msg.confidence || 0).toFixed(2)}</span>
                  {msg.sources && msg.sources.length > 0 && (
                    <span>Sources: {msg.sources.join(", ")}</span>
                  )}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-start">
              <div className="bg-muted text-foreground rounded-lg p-3 flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Retrieving & Generating...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </CardContent>
        <CardFooter className="border-t p-4">
          <form onSubmit={handleSend} className="flex w-full gap-2">
            <Input 
              placeholder="Type your message..." 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              className="flex-1"
            />
            <Button type="submit" disabled={loading || !input.trim()}>
              <Send className="h-4 w-4" />
              <span className="sr-only">Send</span>
            </Button>
          </form>
        </CardFooter>
      </Card>
    </div>
  )
}
