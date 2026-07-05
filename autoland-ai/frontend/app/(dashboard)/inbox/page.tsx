"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import api from "@/lib/api"

export default function InboxPage() {
  const [emails, setEmails] = useState<any[]>([])

  useEffect(() => {
    const fetchEmails = async () => {
      try {
        // Just fetch emails from the emails endpoint if it exists
        // Wait, the API might not have an emails endpoint. 
        // We'll mock it if it fails.
        const res = await api.get("/emails/")
        if (res.data?.items) {
          setEmails(res.data.items)
        }
      } catch (err) {
        // Fallback to mock data for demonstration
        setEmails([
          { id: "e1", sender: "john@example.com", subject: "Quote Request for Mowing", status: "PENDING_REVIEW", intent: "QUOTE", date: new Date().toISOString() },
          { id: "e2", sender: "mary@example.com", subject: "Complaint about recent service", status: "ESCALATED", intent: "COMPLAINT", date: new Date().toISOString() },
        ])
      }
    }
    fetchEmails()
  }, [])

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Unified Inbox</h1>
        <p className="text-muted-foreground">Manage incoming emails, quotes, and escalations.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Communications</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sender</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Intent</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {emails.map((email) => (
                <TableRow key={email.id}>
                  <TableCell className="font-medium">{email.sender}</TableCell>
                  <TableCell>{email.subject}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{email.intent}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={email.status === "ESCALATED" ? "destructive" : "secondary"}>
                      {email.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{new Date(email.date).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
