import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function seedSampleProjects(ownerUid: string, ownerName: string): Promise<boolean> {
  const sentinelRef = doc(db, 'projects', 'sample_neon_courier');
  const existing = await getDoc(sentinelRef);
  if (existing.exists()) {
    return false;
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  const samples = [
    {
      id: 'sample_neon_courier',
      project: {
        title: 'Neon Courier: Protocol Zero',
        shortDescription: 'Original cyberpunk anime short series seeking English dub voice cast and audio mix engineer.',
        description:
          'Set in rain-drenched Neo-Tokyo 2099, an encrypted courier uncovers a memory black-market inside the city transit grid. Seeking sharp, grounded voice performances with anime dubbing energy.',
        coverImage: '/src/assets/images/project_cyber_anime_1797019702970.jpg',
        projectType: 'animation',
        isOriginal: true,
        paymentType: 'paid',
        budgetRange: '$150 - $400 per episode',
        deadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 16),
        status: 'open',
        isFeatured: true,
        inStudio: true,
        tags: ['cyberpunk', 'anime', 'english dub', 'sci-fi'],
        discordLink: '',
        googleFormUrl: '',
        ownerUid,
        ownerName,
        rolesCount: 2,
        submissionsCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      roles: [
        {
          id: 'role_kuro',
          name: 'Kuro Takahashi (Lead Courier)',
          description: 'Dry-witted, battle-weary courier in his mid-20s. Needs natural conversational grit with sharp combat effort takes.',
          roleType: 'voice_actor',
          genderPreference: 'male',
          ageRange: '20s',
          paymentType: 'paid',
          paymentAmount: '$300 / episode',
          auditionLines: 'LINE 1 (Calm, guarded): "Packet is sealed. You open the case before we clear sector four, the contract burns."\nLINE 2 (Urgent, breathless): "Down! On the rail—two drones closing fast!"',
          status: 'open',
          submissionsCount: 0,
        },
        {
          id: 'role_vex',
          name: 'Vex (Signal Broker)',
          description: 'Fast-talking underground hacker running interference from an orbital relay.',
          roleType: 'voice_actor',
          genderPreference: 'female',
          ageRange: '20s',
          paymentType: 'paid',
          paymentAmount: '$200 / episode',
          auditionLines: 'LINE 1 (Playful, confident): "Relax, Kuro. I hijacked their grid ten minutes ago—you just have to outrun gravity."',
          status: 'open',
          submissionsCount: 0,
        },
      ],
    },
    {
      id: 'sample_emerald_monolith',
      project: {
        title: 'Echoes of the Cedar Monolith',
        shortDescription: 'Dark fantasy anime dub & audio drama adaptation casting ensemble actors and foley sound designer.',
        description:
          'When an ancient emerald rune stone awakens beneath a cedar shrine, a village archivist and a wandering sentinel must decipher the forgotten pact before winter.',
        coverImage: '/src/assets/images/project_fantasy_dub_1797019704017.jpg',
        projectType: 'audio_drama',
        isOriginal: true,
        paymentType: 'paid',
        budgetRange: '$100 - $250 per role',
        deadline: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 16),
        status: 'open',
        isFeatured: true,
        inStudio: true,
        tags: ['fantasy', 'audio drama', 'ensemble'],
        discordLink: '',
        googleFormUrl: '',
        ownerUid,
        ownerName,
        rolesCount: 2,
        submissionsCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      roles: [
        {
          id: 'role_sena',
          name: 'Sena (Shrine Archivist)',
          description: 'Warm, articulate narrator-protagonist carrying quiet resolve.',
          roleType: 'voice_actor',
          genderPreference: 'female',
          ageRange: 'Late Teens / 20s',
          paymentType: 'paid',
          paymentAmount: '$220 flat',
          auditionLines: 'LINE 1 (Reflective): "Every cedar in this valley remembers the oath carved into the stone."',
          status: 'open',
          submissionsCount: 0,
        },
        {
          id: 'role_mix',
          name: 'Dialogue & Foley Mix Engineer',
          description: 'Clean dialogue leveling, forest ambience layering, and mastering to -14 LUFS.',
          roleType: 'audio_engineer',
          genderPreference: 'any',
          ageRange: 'Any',
          paymentType: 'paid',
          paymentAmount: '$250 flat',
          auditionLines: 'Submit a 30-60 second stereo mix reel demonstrating dialogue + ambience.',
          status: 'open',
          submissionsCount: 0,
        },
      ],
    },
    {
      id: 'sample_orbital_frame',
      project: {
        title: 'Orbital Frame: Vanguard',
        shortDescription: 'Mecha tactical indie game looking for cockpit combat comms & mission control voices.',
        description:
          'Fast-paced mecha action title needing crisp radio-comms voice acting for squadron pilots and orbital flight directors.',
        coverImage: '/src/assets/images/project_mecha_game_1797019703847.jpg',
        projectType: 'videogame',
        isOriginal: true,
        paymentType: 'deferred',
        budgetRange: 'Rev-share + milestone bonus',
        deadline: new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 16),
        status: 'open',
        isFeatured: false,
        inStudio: false,
        tags: ['mecha', 'videogame', 'sci-fi', 'combat'],
        discordLink: '',
        googleFormUrl: '',
        ownerUid,
        ownerName,
        rolesCount: 1,
        submissionsCount: 0,
        createdAt: now,
        updatedAt: now,
      },
      roles: [
        {
          id: 'role_ren',
          name: 'Pilot Ren (Callsign Vanguard-1)',
          description: 'Focused tactical squadron leader under high-G combat pressure.',
          roleType: 'voice_actor',
          genderPreference: 'any',
          ageRange: '20s-30s',
          paymentType: 'deferred',
          paymentAmount: 'Rev-share',
          auditionLines: 'LINE 1 (Radio comms, intense): "All wings, break left! Reactor lock confirmed—firing main thrusters now!"',
          status: 'open',
          submissionsCount: 0,
        },
      ],
    },
  ];

  for (const item of samples) {
    batch.set(doc(db, 'projects', item.id), item.project);
    for (const r of item.roles) {
      batch.set(doc(db, 'projects', item.id, 'roles', r.id), {
        projectId: item.id,
        name: r.name,
        description: r.description,
        roleType: r.roleType,
        genderPreference: r.genderPreference,
        ageRange: r.ageRange,
        paymentType: r.paymentType,
        paymentAmount: r.paymentAmount,
        auditionLines: r.auditionLines,
        roleImage: '',
        status: r.status,
        castUid: '',
        castUserName: '',
        submissionsCount: r.submissionsCount,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  try {
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'projects');
  }
}
