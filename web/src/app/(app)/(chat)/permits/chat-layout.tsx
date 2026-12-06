/**
 * The chat pages' frame (desktop): the chat list against the menu rail, then the conversation filling
 * the rest of the screen with its column centered in it. The (chat) group's layout gives it the full width.
 */
export function ChatLayout({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="lg:flex lg:min-h-screen">
      {list}
      <div className="min-w-0 flex-1 lg:px-8 lg:pt-10">{children}</div>
    </div>
  );
}
