import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function seedInitialClanData(adminUid: string): Promise<void> {
  const path = 'seed';
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const events = [
      {
        id: 'evt-asedio-giran',
        title: 'Asedio de Giran Castle',
        description:
          'Movilización total de las parties principales y escuadrones de apoyo para defender el castillo y asegurar impuestos semanales.',
        category: 'siege',
        bonusMultiplier: 'x2 Puntos de Clan',
        pointsReward: 180,
        startAt: '2026-12-27T21:00',
        status: 'active',
        isPublic: true,
        participantsCount: 14,
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'evt-raid-valakas',
        title: 'Incursión épica: Valakas',
        description:
          'Asalto coordinado al nido de fuego. Asistencia obligatoria por WhatsApp y Discord 30 minutos antes del spawn.',
        category: 'raid',
        bonusMultiplier: 'x3 Loot Priority',
        pointsReward: 250,
        startAt: '2026-12-29T22:00',
        status: 'scheduled',
        isPublic: true,
        participantsCount: 9,
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'evt-bonus-drop',
        title: 'Bonificación de Fin de Semana',
        description:
          'Activa el detector de Lineage 2 durante el evento para duplicar los puntos de presencia en el clan.',
        category: 'bonus',
        bonusMultiplier: 'x2 Drop / x2 Presencia',
        pointsReward: 100,
        startAt: '2026-12-26T18:00',
        status: 'active',
        isPublic: true,
        participantsCount: 21,
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      },
    ];

    events.forEach((evt) => {
      batch.set(doc(db, 'events', evt.id), evt);
    });

    const rewards = [
      {
        id: 'rwd-scroll-bless-weapon',
        title: 'Pack Blessed Enchant Weapon S',
        description: 'Set de pergaminos Blessed S-Grade entregado por el tesorero del clan dentro del juego.',
        category: 'points',
        costPoints: 400,
        minReferralLevel: 0,
        stock: 15,
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rwd-cofre-miembro',
        title: 'Cofre Exclusivo Nivel Miembro',
        description: 'Consumibles completos de asedio (Greater CP, Quick Healing, Elixir) para reclutadores Nivel 2 o superior.',
        category: 'referral',
        costPoints: 150,
        minReferralLevel: 2,
        stock: 30,
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rwd-joya-epica',
        title: 'Prioridad de Sorteo: Joya Épica',
        description: 'Boleto de prioridad para el próximo reparto mensual de Baium / Queen Ant entre los más activos.',
        category: 'event',
        costPoints: 900,
        minReferralLevel: 0,
        stock: 8,
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rwd-insignia-lider',
        title: 'Recompensa Suprema de Líder',
        description: 'Set estético de temporada + pack de Adena reservado para rangos Nivel 4 Comandante y Nivel 5 Líder.',
        category: 'referral',
        costPoints: 500,
        minReferralLevel: 4,
        stock: 5,
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      },
    ];

    rewards.forEach((rwd) => {
      batch.set(doc(db, 'rewards', rwd.id), rwd);
    });

    const downloads = [
      {
        id: 'dl-client-interlude',
        title: 'Cliente Lineage 2 Interlude Limpio',
        description: 'Instalador completo crónica C6 Interlude optimizado para Windows 10/11 sin errores de textura.',
        version: 'C6 Interlude',
        sizeLabel: '3.2 GB',
        category: 'client',
        downloadUrl: 'https://www.lineage2.com',
        isPublic: true,
        createdAt: now,
      },
      {
        id: 'dl-clan-patch',
        title: 'Parche Oficial LSP Gamer',
        description: 'Interfaz limpia con colores de raid, radar de objetivos, emblema LSP Gamer y fuentes optimizadas.',
        version: 'v2.4',
        sizeLabel: '148 MB',
        category: 'patch',
        downloadUrl: '#parche-lsp-gamer',
        isPublic: true,
        createdAt: now,
      },
      {
        id: 'dl-detector-agent',
        title: 'Detector Automático L2.exe',
        description: 'Script PowerShell liviano que detecta cuando abres Lineage 2 y acumula tus horas automáticamente en el dashboard.',
        version: 'v1.2',
        sizeLabel: '4 KB',
        category: 'detector',
        downloadUrl: '/api/downloads/detector-script',
        isPublic: true,
        createdAt: now,
      },
    ];

    downloads.forEach((dl) => {
      batch.set(doc(db, 'downloads', dl.id), dl);
    });

    batch.set(doc(db, 'notifications', 'notif-bienvenida'), {
      id: 'notif-bienvenida',
      title: 'Bonificación activa: Asedio de Giran',
      message:
        'Ya están abiertos los registros para el Asedio de Giran y el multiplicador x2 de puntos de presencia durante todo el fin de semana.',
      category: 'bonus',
      isPublic: true,
      createdBy: adminUid,
      createdAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
