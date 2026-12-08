// the place the AI agent will live; it is switched off until that part is built
export function ChatPanel() {
  return (
    <div className="panel chat">
      <h3>Ask the fleet</h3>
      <p className="empty">Coming soon: an AI agent you can ask about the cars and deliveries.</p>
      <form className="chat-form" onSubmit={(event) => event.preventDefault()}>
        <input type="text" disabled aria-label="Message to the AI agent (not available yet)" placeholder="Not available yet" />
        <button type="submit" className="button" disabled>
          Send
        </button>
      </form>
    </div>
  );
}