import { promises as fs } from 'fs';
import path from 'path';
import { HumanMessage, AIMessage, type BaseMessage } from '@langchain/core/messages';

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export class SakhiMemory {
  private historyPath = path.join(process.cwd(), 'history.json');

  async getContext(): Promise<Message[]> {
    try {
      const data = await fs.readFile(this.historyPath, 'utf-8');
      const history: Message[] = JSON.parse(data);
      return history.slice(-10); // Keep last 10 turns
    } catch (error) {
      return [];
    }
  }

  /**
   * Convert stored history into LangChain BaseMessage[] for direct injection into model chains
   */
  async getLangChainMessages(): Promise<BaseMessage[]> {
    const history = await this.getContext();
    return history
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => {
        if (m.role === 'user') return new HumanMessage(m.content);
        return new AIMessage(m.content);
      });
  }

  async appendMessage(role: 'user' | 'assistant', content: string): Promise<void> {
    const history = await this.getContext();
    history.push({ role, content });
    // Keep only last 20 messages to prevent unbounded growth
    const trimmed = history.slice(-20);
    await fs.writeFile(this.historyPath, JSON.stringify(trimmed, null, 2), 'utf-8');
  }

  async clear(): Promise<void> {
    await fs.writeFile(this.historyPath, '[]', 'utf-8');
  }
}
