/**
 * The chat pages' frame (desktop): the chat list against the menu rail, then the conversation filling
 * the rest of the screen with its column centered in it. `data-chat` tells the app layout to let this
 * page use the full width (see (app)/layout.tsx).
 */
export function ChatLayout({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  return (
    <div data-chat className="lg:flex lg:min-h-screen">
      {list}
      <div className="min-w-0 flex-1 lg:px-8 lg:pt-10">{children}</div>
    </div>
  );
}
