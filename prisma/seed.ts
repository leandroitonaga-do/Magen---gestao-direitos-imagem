/**
 * Seed de desenvolvimento (Seção 21 do escopo):
 * 2 unidades, 5 usuários, 10 alunos, 8 responsáveis, 2 modelos de termo,
 * 3 versões, autorizações ativas/vencidas/revogadas, 3 eventos, fotografias
 * fictícias (SVG neutros — nunca fotos reais), tarefas de revisão e auditoria.
 *
 * Senha de todos os usuários: positivo123
 */

import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

const STORAGE_ROOT = path.resolve(process.cwd(), process.env.LOCAL_STORAGE_DIR || "./var/storage");

function sha256(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

/** Gera um SVG placeholder neutro (sem pessoas reais) e grava no armazenamento local. */
function writePlaceholderImage(logicalPath: string, label: string, hue: number): {
  sha256: string;
  sizeBytes: number;
} {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${hue},70%,88%)"/>
      <stop offset="1" stop-color="hsl(${(hue + 40) % 360},65%,74%)"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <circle cx="${120 + (hue % 400)}" cy="${140 + (hue % 220)}" r="90" fill="hsl(${(hue + 180) % 360},55%,62%)" opacity="0.55"/>
  <rect x="${480 - (hue % 180)}" y="330" width="240" height="160" rx="24" fill="hsl(${(hue + 90) % 360},50%,58%)" opacity="0.5"/>
  <text x="40" y="560" font-family="Inter,system-ui,sans-serif" font-size="30" font-weight="700" fill="#1f2937" opacity="0.75">${label}</text>
</svg>`;
  const abs = path.join(STORAGE_ROOT, logicalPath.replace(/^\/+/, ""));
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, svg, "utf8");
  return { sha256: sha256(svg), sizeBytes: Buffer.byteLength(svg) };
}

async function main() {
  console.log("→ Limpando o banco…");
  // ordem respeita as chaves estrangeiras
  await db.processingJob.deleteMany();
  await db.auditLog.deleteMany();
  await db.notification.deleteMany();
  await db.reviewTask.deleteMany();
  await db.photoPermissionEvaluation.deleteMany();
  await db.faceMatch.deleteMany();
  await db.detectedFace.deleteMany();
  await db.photoAsset.deleteMany();
  await db.photoEvent.deleteMany();
  await db.faceReference.deleteMany();
  await db.faceProfile.deleteMany();
  await db.consentRevocation.deleteMany();
  await db.consentEvidence.deleteMany();
  await db.consentAuthorizationPurpose.deleteMany();
  await db.consentAuthorization.deleteMany();
  await db.consentTermVersion.deleteMany();
  await db.consentTermTemplate.deleteMany();
  await db.consentPurpose.deleteMany();
  await db.guardianStudentRelationship.deleteMany();
  await db.employee.deleteMany();
  await db.guardian.deleteMany();
  await db.student.deleteMany();
  await db.person.deleteMany();
  await db.roleAssignment.deleteMany();
  await db.user.deleteMany();
  await db.schoolUnit.deleteMany();
  await db.organization.deleteMany();

  console.log("→ Organização e unidades…");
  const org = await db.organization.create({
    data: { name: "Colégio Positivo", slug: "colegio-positivo", timezone: "America/Sao_Paulo" },
  });

  const semeador = await db.schoolUnit.create({
    data: {
      organizationId: org.id,
      name: "Colégio Semeador",
      code: "SEM",
      city: "Curitiba",
      brandLogoPath: "/marcas/semeador.png",
    },
  });
  const vilaOlimpia = await db.schoolUnit.create({
    data: {
      organizationId: org.id,
      name: "Colégio Vila Olímpia",
      code: "VLO",
      city: "Curitiba",
      brandLogoPath: "/marcas/vila-olimpia.png",
    },
  });

  console.log("→ Usuários e papéis…");
  const senha = await bcrypt.hash("positivo123", 10);
  const [admin, unitAdmin, juridico, fotografo, revisora] = await Promise.all([
    db.user.create({
      data: {
        organizationId: org.id,
        name: "Ana Souza",
        email: "admin@colegiopositivo.com.br",
        passwordHash: senha,
        roles: { create: [{ role: "ORGANIZATION_ADMIN" }] },
      },
    }),
    db.user.create({
      data: {
        organizationId: org.id,
        name: "Bruno Lima",
        email: "unidade@colegiopositivo.com.br",
        passwordHash: senha,
        roles: { create: [{ role: "UNIT_ADMIN", schoolUnitId: semeador.id }] },
      },
    }),
    db.user.create({
      data: {
        organizationId: org.id,
        name: "Carla Nogueira",
        email: "juridico@colegiopositivo.com.br",
        passwordHash: senha,
        roles: { create: [{ role: "LEGAL_REVIEWER" }] },
      },
    }),
    db.user.create({
      data: {
        organizationId: org.id,
        name: "Diego Ramos",
        email: "fotografo@colegiopositivo.com.br",
        passwordHash: senha,
        roles: { create: [{ role: "PHOTOGRAPHER" }] },
      },
    }),
    db.user.create({
      data: {
        organizationId: org.id,
        name: "Elisa Prado",
        email: "revisor@colegiopositivo.com.br",
        passwordHash: senha,
        roles: { create: [{ role: "REVIEWER" }] },
      },
    }),
  ]);

  console.log("→ Finalidades…");
  const purposeData = [
    { code: "site", label: "Site institucional" },
    { code: "redes_sociais", label: "Redes sociais" },
    { code: "material_impresso", label: "Material impresso" },
    { code: "mural_interno", label: "Mural interno" },
    { code: "imprensa", label: "Divulgação à imprensa" },
  ];
  const purposes: Record<string, string> = {};
  for (const p of purposeData) {
    const created = await db.consentPurpose.create({
      data: { organizationId: org.id, ...p },
    });
    purposes[p.code] = created.id;
  }

  console.log("→ Modelos e versões de termo…");
  const corpoAlunoV1 = `# Termo de Autorização de Uso de Imagem — Aluno (v1)\n\n[⚠️ TEXTO DE EXEMPLO — pendente de revisão do DPO e da assessoria jurídica]\n\nAutorizo o uso da imagem do(a) aluno(a) nas finalidades selecionadas, pelo período indicado…`;
  const corpoAlunoV2 = `# Termo de Autorização de Uso de Imagem — Aluno (v2)\n\n[⚠️ TEXTO DE EXEMPLO — pendente de revisão do DPO e da assessoria jurídica]\n\nVersão revisada: inclui detalhamento de canais, prazo de retenção e instruções de revogação…`;
  const corpoFunc = `# Termo de Autorização de Uso de Imagem — Funcionários e Equipes (v1)\n\n[⚠️ TEXTO DE EXEMPLO — pendente de revisão do DPO e da assessoria jurídica]\n\nAutorizo o uso da minha imagem em ações institucionais…`;

  const termoAluno = await db.consentTermTemplate.create({
    data: {
      organizationId: org.id,
      name: "Termo de Uso de Imagem — Alunos",
      description: "Assinado pelo responsável legal do aluno.",
    },
  });
  const termoFunc = await db.consentTermTemplate.create({
    data: {
      organizationId: org.id,
      name: "Termo de Uso de Imagem — Funcionários e Equipes",
      description: "Assinado pelo próprio titular.",
    },
  });

  const versaoAlunoV1 = await db.consentTermVersion.create({
    data: {
      templateId: termoAluno.id,
      version: 1,
      title: "Autorização de uso de imagem — alunos",
      bodyMarkdown: corpoAlunoV1,
      contentHash: sha256(corpoAlunoV1),
      status: "ARCHIVED",
      publishedAt: new Date("2025-01-15T12:00:00Z"),
    },
  });
  const versaoAlunoV2 = await db.consentTermVersion.create({
    data: {
      templateId: termoAluno.id,
      version: 2,
      title: "Autorização de uso de imagem — alunos (revisada)",
      bodyMarkdown: corpoAlunoV2,
      contentHash: sha256(corpoAlunoV2),
      status: "PUBLISHED",
      publishedAt: new Date("2026-01-10T12:00:00Z"),
    },
  });
  const versaoFuncV1 = await db.consentTermVersion.create({
    data: {
      templateId: termoFunc.id,
      version: 1,
      title: "Autorização de uso de imagem — funcionários e equipes",
      bodyMarkdown: corpoFunc,
      contentHash: sha256(corpoFunc),
      status: "PUBLISHED",
      publishedAt: new Date("2026-01-10T12:00:00Z"),
    },
  });

  console.log("→ Pessoas (alunos, responsáveis, funcionários)…");
  const nomesAlunos = [
    ["Miguel Ferraz", semeador.id, "6º ano", "6A"],
    ["Helena Castro", semeador.id, "6º ano", "6A"],
    ["Arthur Menezes", semeador.id, "7º ano", "7B"],
    ["Alice Duarte", semeador.id, "8º ano", "8A"],
    ["Bernardo Pires", semeador.id, "9º ano", "9C"],
    ["Laura Campos", vilaOlimpia.id, "6º ano", "6B"],
    ["Davi Rocha", vilaOlimpia.id, "7º ano", "7A"],
    ["Manuela Braga", vilaOlimpia.id, "8º ano", "8B"],
    ["Pedro Antunes", vilaOlimpia.id, "9º ano", "9A"],
    ["Sofia Teles", vilaOlimpia.id, "1ª série EM", "1A"],
  ] as const;

  const alunos: { personId: string; studentId: string; unitId: string; nome: string }[] = [];
  for (const [nome, unitId, grade, className] of nomesAlunos) {
    const person = await db.person.create({
      data: {
        schoolUnitId: unitId,
        type: "STUDENT",
        fullName: nome,
        birthDate: new Date("2013-03-10T00:00:00Z"),
        student: { create: { grade, className, enrollmentCode: `MAT-${1000 + alunos.length}` } },
      },
      include: { student: true },
    });
    alunos.push({ personId: person.id, studentId: person.student!.id, unitId, nome });
  }

  const nomesResponsaveis = [
    "Fernanda Ferraz",
    "Ricardo Castro",
    "Patrícia Menezes",
    "Gustavo Duarte",
    "Juliana Pires",
    "Marcos Campos",
    "Renata Rocha",
    "Otávio Braga",
  ];
  const responsaveis: { personId: string; guardianId: string; nome: string }[] = [];
  for (const [i, nome] of nomesResponsaveis.entries()) {
    const unitId = i < 5 ? semeador.id : vilaOlimpia.id;
    const person = await db.person.create({
      data: {
        schoolUnitId: unitId,
        type: "GUARDIAN",
        fullName: nome,
        email: `${nome.toLowerCase().replace(/\s+/g, ".")}@example.com`,
        guardian: { create: {} },
      },
      include: { guardian: true },
    });
    responsaveis.push({ personId: person.id, guardianId: person.guardian!.id, nome });
  }

  // vínculos responsável-aluno (responsáveis 0..7; alunos 8 e 9 dividem responsáveis 6 e 7)
  const vinculos: [number, number][] = [
    [0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [6, 8], [7, 9],
  ];
  for (const [g, a] of vinculos) {
    await db.guardianStudentRelationship.create({
      data: {
        guardianId: responsaveis[g]!.guardianId,
        studentId: alunos[a]!.studentId,
        kinship: g % 2 === 0 ? "MOTHER" : "FATHER",
      },
    });
  }

  const professor = await db.person.create({
    data: {
      schoolUnitId: semeador.id,
      type: "EMPLOYEE",
      fullName: "Tiago Almeida",
      employee: { create: { jobTitle: "Professor de Educação Física", team: "Esportes" } },
    },
  });
  await db.person.create({
    data: {
      schoolUnitId: vilaOlimpia.id,
      type: "EMPLOYEE",
      fullName: "Vera Siqueira",
      employee: { create: { jobTitle: "Coordenadora Pedagógica", team: "Coordenação" } },
    },
  });

  console.log("→ Autorizações (ativas, vencendo, vencidas, revogadas, pendente)…");
  const canais = ["site", "redes_sociais", "mural_interno"];
  const evidencia = (authorizationId: string, hash: string) =>
    db.consentEvidence.create({
      data: {
        authorizationId,
        type: "ACCEPT_METADATA",
        dataJson: {
          ip: "203.0.113.10",
          userAgent: "Mozilla/5.0 (seed)",
          termContentHash: hash,
        },
        sha256: sha256(`${authorizationId}:${hash}`),
      },
    });

  const criarAutorizacao = async (opts: {
    aluno: (typeof alunos)[number];
    responsavelIdx: number;
    status: string;
    inicio: Date;
    fim: Date;
    versaoId: string;
    versaoHash: string;
    finalidades: string[];
    assinada?: boolean;
  }) => {
    const auth = await db.consentAuthorization.create({
      data: {
        personId: opts.aluno.personId,
        guardianId: responsaveis[opts.responsavelIdx]!.guardianId,
        termVersionId: opts.versaoId,
        status: opts.status,
        startDate: opts.inicio,
        endDate: opts.fim,
        channelsJson: canais,
        signedAt: opts.assinada === false ? null : opts.inicio,
        signerIp: opts.assinada === false ? null : "203.0.113.10",
        signerUserAgent: opts.assinada === false ? null : "Mozilla/5.0 (seed)",
        documentHash: opts.assinada === false ? null : opts.versaoHash,
        purposes: {
          create: opts.finalidades.map((code) => ({ purposeId: purposes[code]! })),
        },
      },
    });
    if (opts.assinada !== false) await evidencia(auth.id, opts.versaoHash);
    return auth;
  };

  const hoje = new Date();
  const ano = hoje.getUTCFullYear();
  const inicioAno = new Date(Date.UTC(ano, 0, 20));
  const fimAno = new Date(Date.UTC(ano, 11, 20));

  // 6 ativas (alunos 0-5); a do aluno 5 vence em ~20 dias (aparece em "vencendo")
  for (let i = 0; i <= 5; i++) {
    await criarAutorizacao({
      aluno: alunos[i]!,
      responsavelIdx: vinculos.find(([, a]) => a === i)![0],
      status: "ACTIVE",
      inicio: inicioAno,
      fim: i === 5 ? new Date(Date.now() + 20 * 86_400_000) : fimAno,
      versaoId: versaoAlunoV2.id,
      versaoHash: versaoAlunoV2.contentHash,
      finalidades: i % 2 === 0 ? ["site", "redes_sociais", "mural_interno"] : ["site", "mural_interno"],
    });
  }

  // 2 vencidas (alunos 6 e 7, termo v1 do ano passado)
  for (const i of [6, 7]) {
    await criarAutorizacao({
      aluno: alunos[i]!,
      responsavelIdx: vinculos.find(([, a]) => a === i)![0],
      status: "EXPIRED",
      inicio: new Date(Date.UTC(ano - 1, 0, 20)),
      fim: new Date(Date.UTC(ano - 1, 11, 20)),
      versaoId: versaoAlunoV1.id,
      versaoHash: versaoAlunoV1.contentHash,
      finalidades: ["site", "redes_sociais"],
    });
  }

  // 1 revogada (aluno 8)
  const revogada = await criarAutorizacao({
    aluno: alunos[8]!,
    responsavelIdx: 6,
    status: "REVOKED",
    inicio: inicioAno,
    fim: fimAno,
    versaoId: versaoAlunoV2.id,
    versaoHash: versaoAlunoV2.contentHash,
    finalidades: ["site", "redes_sociais", "mural_interno"],
  });
  await db.consentAuthorization.update({
    where: { id: revogada.id },
    data: {
      revokedAt: new Date(Date.now() - 5 * 86_400_000),
      revokeReason: "Solicitação da família por decisão pessoal.",
    },
  });
  await db.consentRevocation.create({
    data: {
      authorizationId: revogada.id,
      reason: "Solicitação da família por decisão pessoal.",
      requestedBy: responsaveis[6]!.nome,
      requestChannel: "E-mail à secretaria",
    },
  });

  // 1 pendente de assinatura (aluno 9), com token público
  await db.consentAuthorization.create({
    data: {
      personId: alunos[9]!.personId,
      guardianId: responsaveis[7]!.guardianId,
      termVersionId: versaoAlunoV2.id,
      status: "PENDING_SIGNATURE",
      startDate: hoje,
      endDate: fimAno,
      signToken: randomUUID(),
      signTokenExpiry: new Date(Date.now() + 15 * 86_400_000),
      purposes: { create: [{ purposeId: purposes["site"]! }] },
    },
  });

  // funcionário com termo próprio ativo
  await db.consentAuthorization.create({
    data: {
      personId: professor.id,
      termVersionId: versaoFuncV1.id,
      status: "ACTIVE",
      startDate: inicioAno,
      endDate: fimAno,
      signedAt: inicioAno,
      signerIp: "203.0.113.11",
      signerUserAgent: "Mozilla/5.0 (seed)",
      documentHash: versaoFuncV1.contentHash,
      channelsJson: canais,
      purposes: {
        create: [{ purposeId: purposes["site"]! }, { purposeId: purposes["redes_sociais"]! }],
      },
    },
  });

  console.log("→ Perfis faciais de referência…");
  const comReferencia = [0, 1, 2, 3, 4, 5, 8];
  for (const i of comReferencia) {
    const aluno = alunos[i]!;
    const img = writePlaceholderImage(
      `/${ano}/referencias/${aluno.personId}.svg`,
      `Referência facial (placeholder) — ${aluno.nome}`,
      40 * i + 10,
    );
    await db.faceProfile.create({
      data: {
        personId: aluno.personId,
        provider: "mock",
        externalId: `mock-profile-${aluno.personId}`,
        status: "ENROLLED",
        references: {
          create: {
            storagePath: `/${ano}/referencias/${aluno.personId}.svg`,
            sha256: img.sha256,
            source: "SIGNATURE_FLOW",
          },
        },
      },
    });
  }

  console.log("→ Eventos e fotografias…");
  const eventos = [
    {
      unit: semeador,
      code: `ESP-${ano}-00001`,
      title: "Festival de Futsal",
      category: "ESP",
      description: "Fase final do festival interno de futsal.",
      purpose: "redes_sociais",
      tags: ["futsal", "fund2"],
      fotos: 5,
    },
    {
      unit: vilaOlimpia,
      code: `EVE-${ano}-00002`,
      title: "Festa Junina",
      category: "EVE",
      description: "Festa junina aberta às famílias.",
      purpose: "site",
      tags: ["festa-junina", "comunidade"],
      fotos: 4,
    },
    {
      unit: semeador,
      code: `SES-${ano}-00003`,
      title: "Sessão de Retratos — Formandos",
      category: "SES",
      description: "Retratos individuais dos formandos do 9º ano.",
      purpose: "material_impresso",
      tags: ["formandos", "retratos"],
      fotos: 3,
    },
  ] as const;

  // narrativa dos estados das fotos, ciclando por evento
  const roteiroFotos = [
    { status: "AUTHORIZED", faces: [0, 1], reason: null },
    { status: "BLOCKED", faces: [0, 6], reason: "Pessoa com termo de autorização vencido aparece na imagem." },
    { status: "REVIEW_REQUIRED", faces: [2], reason: "Correspondência facial aguardando revisão humana." },
    { status: "UNIDENTIFIED_FACE", faces: [-1], reason: "Um rosto não foi identificado." },
    { status: "NO_FACE_DETECTED", faces: [], reason: null },
    { status: "AUTHORIZED", faces: [3], reason: null },
    { status: "BLOCKED", faces: [8], reason: "Autorização revogada pela família." },
    { status: "AUTHORIZED", faces: [4, 5], reason: null },
    { status: "PROCESSING_ERROR", faces: [], reason: "Falha simulada no provedor de detecção." },
    { status: "AUTHORIZED", faces: [1], reason: null },
    { status: "REVIEW_REQUIRED", faces: [5, -1], reason: "Rosto adicional aguardando identificação." },
    { status: "AUTHORIZED", faces: [0], reason: null },
  ];

  let fotoGlobal = 0;
  for (const ev of eventos) {
    const evento = await db.photoEvent.create({
      data: {
        schoolUnitId: ev.unit.id,
        code: ev.code,
        title: ev.title,
        description: ev.description,
        category: ev.category,
        eventDate: new Date(Date.now() - (30 + fotoGlobal) * 86_400_000),
        responsibleUserId: ev.unit.id === semeador.id ? unitAdmin.id : admin.id,
        defaultPurposeId: purposes[ev.purpose]!,
        tagsJson: [...ev.tags],
      },
    });

    for (let f = 0; f < ev.fotos; f++) {
      const plano = roteiroFotos[fotoGlobal % roteiroFotos.length]!;
      const nomeArquivo = `${randomUUID()}.svg`;
      const basePath = `/${ano}/${ev.unit.code}/${ev.code}`;
      const original = writePlaceholderImage(
        `${basePath}/originais/${nomeArquivo}`,
        `${ev.title} — foto ${f + 1} (placeholder)`,
        (fotoGlobal * 47) % 360,
      );
      writePlaceholderImage(
        `${basePath}/miniaturas/${nomeArquivo}`,
        `${ev.title} — foto ${f + 1}`,
        (fotoGlobal * 47) % 360,
      );

      const foto = await db.photoAsset.create({
        data: {
          eventId: evento.id,
          originalFilename: `IMG_${2000 + fotoGlobal}.jpg`,
          storagePath: `${basePath}/originais/${nomeArquivo}`,
          thumbnailPath: `${basePath}/miniaturas/${nomeArquivo}`,
          mimeType: "image/svg+xml",
          sizeBytes: original.sizeBytes,
          sha256: original.sha256,
          status: plano.status,
          statusReason: plano.status === "BLOCKED" ? plano.reason : plano.status === "PROCESSING_ERROR" ? plano.reason : null,
          uploadedById: fotografo.id,
          processedAt: plano.status === "UPLOADED" ? null : new Date(),
        },
      });

      // rostos detectados + correspondências
      const detalhes: { face: string; personId?: string; verdict: string }[] = [];
      for (const [j, alunoIdx] of plano.faces.entries()) {
        const face = await db.detectedFace.create({
          data: {
            photoAssetId: foto.id,
            provider: "mock",
            boundingBox: { x: 0.15 + j * 0.3, y: 0.2, width: 0.16, height: 0.24 },
          },
        });
        if (alunoIdx === -1) {
          await db.faceMatch.create({
            data: {
              detectedFaceId: face.id,
              provider: "mock",
              modelVersion: "mock-1.0",
              confidenceScore: 0.31,
              autoDecision: "NO_MATCH",
            },
          });
          detalhes.push({ face: face.id, verdict: "UNIDENTIFIED" });
        } else {
          const aluno = alunos[alunoIdx]!;
          const needsReview = plano.status === "REVIEW_REQUIRED";
          await db.faceMatch.create({
            data: {
              detectedFaceId: face.id,
              candidatePersonId: aluno.personId,
              provider: "mock",
              externalId: `mock-profile-${aluno.personId}`,
              modelVersion: "mock-1.0",
              confidenceScore: needsReview ? 0.72 : 0.93,
              autoDecision: needsReview ? "NEEDS_REVIEW" : "PROBABLE_MATCH",
              humanDecision: needsReview ? null : "CONFIRMED",
              reviewedById: needsReview ? null : revisora.id,
              reviewedAt: needsReview ? null : new Date(),
            },
          });
          detalhes.push({ face: face.id, personId: aluno.personId, verdict: plano.status });
        }
      }

      if (plano.status !== "UPLOADED" && plano.status !== "PROCESSING_ERROR") {
        await db.photoPermissionEvaluation.create({
          data: {
            photoAssetId: foto.id,
            purposeId: purposes[ev.purpose]!,
            result: plano.status === "NO_FACE_DETECTED" ? "NO_FACE_DETECTED" : plano.status,
            detailsJson: { people: detalhes, reasons: plano.reason ? [plano.reason] : [] },
            triggeredBy: "UPLOAD",
          },
        });
      }

      // tarefas de revisão para os casos que exigem humano
      if (plano.status === "REVIEW_REQUIRED") {
        await db.reviewTask.create({
          data: { type: "FACE_MATCH_REVIEW", photoAssetId: foto.id, assignedToId: revisora.id },
        });
      }
      if (plano.status === "UNIDENTIFIED_FACE") {
        await db.reviewTask.create({
          data: { type: "UNIDENTIFIED_FACE", photoAssetId: foto.id },
        });
      }

      fotoGlobal++;
    }
  }

  console.log("→ Notificações, fila e auditoria…");
  await db.notification.createMany({
    data: [
      {
        userId: admin.id,
        type: "CONSENT_EXPIRING",
        title: "Autorização vence em 20 dias",
        body: `A autorização de ${alunos[5]!.nome} vence em breve. Recomende a renovação ao responsável.`,
      },
      {
        userId: null,
        type: "PHOTO_BLOCKED",
        title: "Fotografias bloqueadas por revogação",
        body: `A revogação da autorização de ${alunos[8]!.nome} bloqueou 1 fotografia do evento EVE-${ano}-00002.`,
      },
      {
        userId: revisora.id,
        type: "REVIEW_PENDING",
        title: "Correspondências aguardando revisão",
        body: "Há tarefas de revisão facial abertas na fila.",
      },
    ],
  });

  await db.processingJob.createMany({
    data: [
      {
        type: "CONSENT_EXPIRY_SCAN",
        payloadJson: { scope: "daily" },
        status: "DONE",
        attempts: 1,
        startedAt: new Date(Date.now() - 3_600_000),
        finishedAt: new Date(Date.now() - 3_590_000),
        idempotencyKey: `expiry-scan-${new Date().toISOString().slice(0, 10)}`,
      },
      {
        type: "PHOTO_PROCESS",
        payloadJson: { note: "falha simulada para o card de falhas" },
        status: "DEAD",
        attempts: 3,
        lastError: "MockFaceRecognitionProvider: timeout simulado",
      },
    ],
  });

  const auditoria: {
    action: string;
    actorUserId?: string;
    actorType: "USER" | "GUARDIAN_PUBLIC" | "SYSTEM";
    entityType?: string;
    metadata?: Record<string, string | number>;
  }[] = [
    { action: "SEED_EXECUTADA", actorType: "SYSTEM", metadata: { ambiente: "desenvolvimento" } },
    { action: "TERM_VERSION_PUBLISHED", actorType: "USER", actorUserId: juridico.id, entityType: "ConsentTermVersion" },
    { action: "CONSENT_SIGNED", actorType: "GUARDIAN_PUBLIC", entityType: "ConsentAuthorization" },
    { action: "CONSENT_REVOKED", actorType: "USER", actorUserId: juridico.id, entityType: "ConsentAuthorization" },
    { action: "PHOTO_UPLOADED", actorType: "USER", actorUserId: fotografo.id, entityType: "PhotoAsset", metadata: { quantidade: 12 } },
    { action: "PHOTO_BLOCKED", actorType: "SYSTEM", entityType: "PhotoAsset", metadata: { motivo: "revogação" } },
    { action: "FACE_MATCH_CONFIRMED", actorType: "USER", actorUserId: revisora.id, entityType: "FaceMatch" },
    { action: "EXPIRY_JOB_RUN", actorType: "SYSTEM", metadata: { vencidasEncontradas: 2 } },
  ];
  for (const a of auditoria) {
    await db.auditLog.create({
      data: {
        action: a.action,
        actorType: a.actorType,
        actorUserId: a.actorUserId ?? null,
        entityType: a.entityType ?? null,
        metadataJson: a.metadata,
        ip: a.actorType === "SYSTEM" ? null : "203.0.113.10",
      },
    });
  }

  console.log("✔ Seed concluída.");
  console.log("  Usuários (senha: positivo123):");
  console.log("   - admin@colegiopositivo.com.br      (Administradora da organização)");
  console.log("   - unidade@colegiopositivo.com.br    (Admin da unidade Semeador)");
  console.log("   - juridico@colegiopositivo.com.br   (Jurídico)");
  console.log("   - fotografo@colegiopositivo.com.br  (Fotógrafo)");
  console.log("   - revisor@colegiopositivo.com.br    (Revisora)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
