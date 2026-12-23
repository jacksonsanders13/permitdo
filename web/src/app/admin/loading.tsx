/** Says nothing about what's here: people who aren't admins get "not found" after it. */
export default function Loading() {
  return <div className="min-h-screen" aria-busy="true" aria-label="Loading" />;
}
