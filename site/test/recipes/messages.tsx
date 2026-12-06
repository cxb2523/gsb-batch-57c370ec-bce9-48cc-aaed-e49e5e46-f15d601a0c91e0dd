import type { InferUITools, UIDataTypes, UIMessage } from 'ai';
import { ChartPart } from './chart-part';
import type { showChart } from './show-chart';

export type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<{ showChart: typeof showChart }>>;

export function Messages({ messages }: { messages: ChatMessage[] }) {
  return messages.map(message => (
    <div key={message.id}>
      {message.parts.map((part, i) =>
        part.type === 'text' ? (
          <p key={i}>{part.text}</p>
        ) : part.type === 'tool-showChart' ? (
          <ChartPart key={part.toolCallId} part={part} />
        ) : null,
      )}
    </div>
  ));
}
