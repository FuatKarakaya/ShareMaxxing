export type Category = { id: string; code: string; labelTr: string }
export type Post = { id: string; authorId: string; title: string | null; body: string; hiddenAt: string | null; createdAt: string; author: { id: string; displayName: string }; category: Category | null }
export type Detail = { question: Post; answers: Post[]; page: number; hasMore: boolean }
