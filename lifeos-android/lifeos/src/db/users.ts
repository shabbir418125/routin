import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users, userSettings } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string, avatarUrl?: string) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'LifeOS User',
        avatarUrl: avatarUrl || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || undefined,
          avatarUrl: avatarUrl || undefined,
          updatedAt: new Date(),
        },
      })
      .returning();

    const existingSettings = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, uid));

    if (existingSettings.length === 0) {
      await db.insert(userSettings).values({ userId: uid }).onConflictDoNothing();
    }

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}
