import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { lanternWishes, practiceLogs, users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  defaultDharmaName = '栖云行者'
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        dharmaName: defaultDharmaName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database error in getOrCreateUser:', error);
    throw new Error('Failed to load practitioner profile.', { cause: error });
  }
}

export async function getSanctuaryState(uid: string, email: string) {
  try {
    const user = await getOrCreateUser(uid, email);

    const logs = await db
      .select()
      .from(practiceLogs)
      .where(eq(practiceLogs.userId, user.id))
      .orderBy(desc(practiceLogs.createdAt))
      .limit(60);

    const lanterns = await db
      .select()
      .from(lanternWishes)
      .where(eq(lanternWishes.userId, user.id))
      .orderBy(desc(lanternWishes.createdAt))
      .limit(20);

    return { user, logs, lanterns };
  } catch (error) {
    console.error('Database error in getSanctuaryState:', error);
    throw new Error('Failed to load sanctuary records.', { cause: error });
  }
}

export async function updatePractitionerProgress(params: {
  uid: string;
  email: string;
  dharmaName?: string;
  woodfishTotal?: number;
  meditatedSeconds?: number;
  preferredSeason?: string;
  logEntry?: {
    activityType: string;
    durationSeconds: number;
    season: string;
    reflection?: string;
  };
}) {
  try {
    const user = await getOrCreateUser(
      params.uid,
      params.email,
      params.dharmaName || '栖云行者'
    );

    const nextWoodfish =
      typeof params.woodfishTotal === 'number'
        ? Math.max(user.woodfishTotal, Math.floor(params.woodfishTotal))
        : user.woodfishTotal;

    const nextMeditated =
      typeof params.meditatedSeconds === 'number'
        ? Math.max(user.meditatedSeconds, Math.floor(params.meditatedSeconds))
        : user.meditatedSeconds;

    const [updated] = await db
      .update(users)
      .set({
        dharmaName: params.dharmaName
          ? params.dharmaName.slice(0, 32)
          : user.dharmaName,
        woodfishTotal: nextWoodfish,
        meditatedSeconds: nextMeditated,
        preferredSeason: params.preferredSeason || user.preferredSeason,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    let createdLog = null;
    if (params.logEntry) {
      const [logRow] = await db
        .insert(practiceLogs)
        .values({
          userId: user.id,
          activityType: params.logEntry.activityType.slice(0, 32),
          durationSeconds: Math.max(
            0,
            Math.floor(params.logEntry.durationSeconds)
          ),
          season: params.logEntry.season.slice(0, 16),
          reflection: (params.logEntry.reflection || '').slice(0, 400),
        })
        .returning();
      createdLog = logRow;
    }

    return { user: updated, createdLog };
  } catch (error) {
    console.error('Database error in updatePractitionerProgress:', error);
    throw new Error('Failed to save mindfulness progress.', { cause: error });
  }
}

export async function createLanternWish(params: {
  uid: string;
  email: string;
  dharmaName: string;
  wishText: string;
  season: string;
  posX: number;
  posZ: number;
}) {
  try {
    const user = await getOrCreateUser(
      params.uid,
      params.email,
      params.dharmaName
    );

    const [row] = await db
      .insert(lanternWishes)
      .values({
        userId: user.id,
        dharmaName: params.dharmaName.slice(0, 32),
        wishText: params.wishText.slice(0, 60),
        season: params.season.slice(0, 16),
        posX: params.posX,
        posZ: params.posZ,
      })
      .returning();

    return row;
  } catch (error) {
    console.error('Database error in createLanternWish:', error);
    throw new Error('Failed to store pond lantern wish.', { cause: error });
  }
}
