# Server-Sent Events (SSE) Integration Guide

## Overview

The backend now supports Server-Sent Events (SSE) for streaming agent thoughts and tool calls in real-time. Both project creation and prompt execution endpoints have been updated to use SSE instead of traditional HTTP responses.

## Endpoint Changes

### 1. POST /api/v1/projects → SSE /api/v1/projects/create

**Previous behavior:** Standard POST request returning a JSON response after project creation completed.

**New behavior:** SSE endpoint that streams real-time events during project creation.

**How to adapt:**

```javascript
// Old approach
const response = await fetch('/api/v1/projects', {
  method: 'POST',
  body: JSON.stringify({ prompt: 'Create a product management system' })
});
const result = await response.json();

// New approach
const eventSource = new EventSource('/api/v1/projects/create?prompt=' + encodeURIComponent('Create a product management system'));

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  switch(data.type) {
    case 'init':
      // Project directory initialized
      console.log('Project initialized:', data.data);
      break;
      
    case 'thought':
      // Agent's reasoning/thought process
      console.log('Agent thought:', data.data.content);
      displayThought(data.data.content, data.data.turn);
      break;
      
    case 'tool_call':
      // Agent is calling a tool
      console.log('Tool called:', data.data.name, data.data.arguments);
      displayToolCall(data.data.name, data.data.arguments);
      break;
      
    case 'tool_result':
      // Tool execution result
      console.log('Tool result:', data.data.name, data.data.result);
      displayToolResult(data.data.name, data.data.result);
      break;
      
    case 'complete':
      // Agent finished execution
      console.log('Complete:', data.data);
      displayCompletion(data.data);
      eventSource.close();
      break;
  }
};

eventSource.onerror = (error) => {
  console.error('SSE error:', error);
  eventSource.close();
};
```

**Important notes:**
- The endpoint now accepts the prompt as a query parameter instead of request body
- You'll receive a stream of events instead of a single response
- Handle the `complete` event to know when the process is finished
- Always implement error handling and close the EventSource when done

### 2. POST /api/v1/projects/:slug/prompt → SSE /api/v1/projects/:slug/prompt

**Previous behavior:** Standard POST request returning JSON with agent results after prompt execution.

**New behavior:** SSE endpoint that streams real-time events during prompt execution.

**How to utilize:**

```javascript
const eventSource = new EventSource(`/api/v1/projects/${projectSlug}/prompt?prompt=` + encodeURIComponent(userPrompt));

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  
  switch(data.type) {
    case 'thought':
      // Display agent's thinking process
      displayAgentThought(data.data.content, data.data.turn);
      break;
      
    case 'tool_call':
      // Show which tool is being executed
      displayToolExecution(data.data.name, data.data.arguments);
      break;
      
    case 'tool_result':
      // Show tool execution results
      displayToolResult(data.data.name, data.data.result);
      break;
      
    case 'complete':
      // Final response with all tool calls
      displayFinalResponse(data.data.content, data.data.toolCalls);
      eventSource.close();
      break;
  }
};

eventSource.onerror = (error) => {
  console.error('SSE error:', error);
  eventSource.close();
};
```

**Important notes:**
- The endpoint now uses GET with query parameters instead of POST
- Same event structure as project creation
- Since you're only creating projects initially, you might not need this immediately
- This endpoint is for subsequent interactions with existing projects

## Event Types Reference

All SSE events follow this structure:

```typescript
{
  type: 'init' | 'thought' | 'tool_call' | 'tool_result' | 'complete',
  data: any
}
```

- **init**: Project initialization (only for createProject)
- **thought**: Agent's reasoning process with content and turn number
- **tool_call**: Tool being invoked with name and arguments
- **tool_result**: Tool execution result with name and result/error
- **complete**: Final completion with content and all tool calls

## UI Recommendations

1. **Real-time progress indicator**: Show a loading state that updates as events arrive
2. **Thought display**: Consider an expandable accordion or collapsible section for agent thoughts
3. **Tool execution log**: Display tool calls and results in a structured format
4. **Error handling**: Gracefully handle connection errors and display user-friendly messages
5. **Connection management**: Always close EventSource connections when components unmount

## Migration Checklist

- [ ] Update project creation form to use EventSource instead of fetch
- [ ] Add UI components for displaying real-time events
- [ ] Implement event type handlers (init, thought, tool_call, tool_result, complete)
- [ ] Add error handling for SSE connections
- [ ] Update prompt execution endpoint if used
- [ ] Test with various prompts to ensure event streaming works correctly
