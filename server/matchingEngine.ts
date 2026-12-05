import { GoogleGenAI } from '@google/genai';
import { db } from './db.ts';

export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

const PROF_RANK: Record<ProficiencyLevel, number> = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
  Expert: 4,
};

// Curated NLP/semantic skill similarity graph (0.0 - 1.0)
const SEMANTIC_SKILL_MAP: Record<string, Record<string, number>> = {
  'react.js': { 'next.js': 0.72, typescript: 0.65, 'tailwind css': 0.45 },
  'next.js': { 'react.js': 0.78, typescript: 0.62, 'node.js': 0.45 },
  'node.js': { 'rest apis': 0.62, typescript: 0.58, python: 0.42 },
  mysql: { postgresql: 0.74, sql: 0.85 },
  postgresql: { mysql: 0.74, sql: 0.85 },
  'rest apis': { 'node.js': 0.60, python: 0.48, 'system design': 0.55 },
  typescript: { 'react.js': 0.65, 'node.js': 0.60, 'next.js': 0.60 },
  docker: { aws: 0.58, 'system design': 0.48 },
  aws: { docker: 0.58, 'system design': 0.52 },
  python: { 'rest apis': 0.52, 'node.js': 0.40 },
  'system design': { 'rest apis': 0.58, aws: 0.52, docker: 0.48 },
  'tailwind css': { 'react.js': 0.45, 'next.js': 0.45 },
};

function computeTokenSimilarity(a: string, b: string): number {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA === normB) return 1.0;
  if (SEMANTIC_SKILL_MAP[normA]?.[normB]) return SEMANTIC_SKILL_MAP[normA][normB];
  if (SEMANTIC_SKILL_MAP[normB]?.[normA]) return SEMANTIC_SKILL_MAP[normB][normA];

  // Jaccard bigram similarity for unseen custom skills
  const bigrams = (s: string) => {
    const clean = s.replace(/[^a-z0-9]/g, '');
    const set = new Set<string>();
    for (let i = 0; i < clean.length - 1; i++) set.add(clean.slice(i, i + 2));
    return set;
  };
  const setA = bigrams(normA);
  const setB = bigrams(normB);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const bg of setA) if (setB.has(bg)) inter++;
  const union = setA.size + setB.size - inter;
  const jaccard = union > 0 ? inter / union : 0;
  return jaccard >= 0.45 ? Number((jaccard * 0.75).toFixed(2)) : 0;
}

export interface ScoringWeights {
  skill_similarity: number;
  proficiency_match: number;
  relevant_experience: number;
  domain_expertise: number;
  availability: number;
}

export function getScoringWeights(): ScoringWeights {
  const row = db
    .prepare(
      'SELECT skill_similarity, proficiency_match, relevant_experience, domain_expertise, availability FROM scoring_weights WHERE id = 1'
    )
    .get() as ScoringWeights | undefined;
  return (
    row || {
      skill_similarity: 40,
      proficiency_match: 25,
      relevant_experience: 15,
      domain_expertise: 10,
      availability: 10,
    }
  );
}

export interface SkillMatchDetail {
  skillId: number;
  skillName: string;
  requiredLevel: ProficiencyLevel;
  employeeLevel: ProficiencyLevel | null;
  matchedVia?: string;
  similarityCredit: number;
  status: 'Exact Match' | 'Proficiency Gap' | 'Related Skill' | 'Missing';
}

export function evaluateEmployeeForProject(
  projectId: number,
  employeeId: number,
  weights: ScoringWeights
) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
  const employee = db
    .prepare(
      `SELECT e.*, d.name as department_name FROM employees e
       JOIN departments d ON d.id = e.department_id
       WHERE e.id = ?`
    )
    .get(employeeId) as any;

  if (!project || !employee) {
    throw new Error('Project or employee not found');
  }

  const reqSkills = db
    .prepare(
      `SELECT prs.*, s.name as skill_name, s.category
       FROM project_required_skills prs
       JOIN skills s ON s.id = prs.skill_id
       WHERE prs.project_id = ?
       ORDER BY prs.weight_priority ASC, s.name ASC`
    )
    .all(projectId) as Array<{
    skill_id: number;
    skill_name: string;
    min_proficiency: ProficiencyLevel;
    weight_priority: number;
    is_mandatory: number;
  }>;

  const empSkills = db
    .prepare(
      `SELECT es.*, s.name as skill_name
       FROM employee_skills es
       JOIN skills s ON s.id = es.skill_id
       WHERE es.employee_id = ?`
    )
    .all(employeeId) as Array<{
    skill_id: number;
    skill_name: string;
    proficiency_level: ProficiencyLevel;
    years_used: number;
  }>;

  const empSkillMap = new Map(empSkills.map((s) => [s.skill_id, s]));

  const exactMatches: SkillMatchDetail[] = [];
  const relatedMatches: SkillMatchDetail[] = [];
  const missingSkills: SkillMatchDetail[] = [];
  const insufficientSkills: SkillMatchDetail[] = [];

  let totalSkillCredit = 0;
  let totalProficiencyCredit = 0;

  for (const req of reqSkills) {
    const exact = empSkillMap.get(req.skill_id);
    const reqRank = PROF_RANK[req.min_proficiency];

    if (exact) {
      totalSkillCredit += 1.0;
      const empRank = PROF_RANK[exact.proficiency_level];
      const profRatio = Math.min(1, empRank / reqRank);
      totalProficiencyCredit += profRatio;

      if (empRank >= reqRank) {
        exactMatches.push({
          skillId: req.skill_id,
          skillName: req.skill_name,
          requiredLevel: req.min_proficiency,
          employeeLevel: exact.proficiency_level,
          similarityCredit: 1.0,
          status: 'Exact Match',
        });
      } else {
        insufficientSkills.push({
          skillId: req.skill_id,
          skillName: req.skill_name,
          requiredLevel: req.min_proficiency,
          employeeLevel: exact.proficiency_level,
          similarityCredit: 1.0,
          status: 'Proficiency Gap',
        });
      }
    } else {
      // Check semantic / transferable similarity
      let bestSim = 0;
      let bestEmpSkill: (typeof empSkills)[0] | null = null;

      for (const es of empSkills) {
        const sim = computeTokenSimilarity(req.skill_name, es.skill_name);
        if (sim > bestSim) {
          bestSim = sim;
          bestEmpSkill = es;
        }
      }

      if (bestSim >= 0.45 && bestEmpSkill) {
        // Transferable skill only gives partial credit, never 1.0 exact match
        totalSkillCredit += bestSim;
        const empRank = PROF_RANK[bestEmpSkill.proficiency_level];
        totalProficiencyCredit += 0.55 * Math.min(1, empRank / reqRank);

        relatedMatches.push({
          skillId: req.skill_id,
          skillName: req.skill_name,
          requiredLevel: req.min_proficiency,
          employeeLevel: bestEmpSkill.proficiency_level,
          matchedVia: bestEmpSkill.skill_name,
          similarityCredit: bestSim,
          status: 'Related Skill',
        });
      } else {
        // Missing skill gets 0 credit
        missingSkills.push({
          skillId: req.skill_id,
          skillName: req.skill_name,
          requiredLevel: req.min_proficiency,
          employeeLevel: null,
          similarityCredit: 0,
          status: 'Missing',
        });
      }
    }
  }

  const reqCount = Math.max(1, reqSkills.length);
  const skillSimilarityScore = Number(((totalSkillCredit / reqCount) * 100).toFixed(1));
  const proficiencyScore = Number(((totalProficiencyCredit / reqCount) * 100).toFixed(1));

  // Experience score
  const minExp = Math.max(1, Number(project.min_experience || 1));
  const expRatio = Math.min(1.0, Number(employee.years_experience || 0) / minExp);
  const experienceScore = Number((expRatio * 100).toFixed(1));

  // Domain expertise score
  const projDomainTokens = String(project.domain_expertise || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
  const empDomainTokens = String(employee.domain_expertise || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  let domainScore = 25;
  if (
    String(project.domain_expertise).toLowerCase() ===
    String(employee.domain_expertise).toLowerCase()
  ) {
    domainScore = 100;
  } else {
    const overlap = projDomainTokens.filter((t) => empDomainTokens.includes(t));
    if (overlap.length > 0) domainScore = 75;
  }

  // Availability score (accounts for workload_percent & status)
  let availabilityScore = 100;
  const workload = Number(employee.workload_percent || 0);
  if (employee.availability_status === 'Allocated' || workload >= 85) {
    availabilityScore = 10;
  } else if (employee.availability_status === 'In Training') {
    availabilityScore = 45;
  } else if (employee.availability_status === 'Partially Available' || workload >= 35) {
    availabilityScore = Math.max(40, 100 - workload);
  } else {
    availabilityScore = Math.max(75, 100 - workload);
  }

  const totalWeight =
    weights.skill_similarity +
      weights.proficiency_match +
      weights.relevant_experience +
      weights.domain_expertise +
      weights.availability || 100;

  const overallScore = Number(
    (
      (skillSimilarityScore * weights.skill_similarity +
        proficiencyScore * weights.proficiency_match +
        experienceScore * weights.relevant_experience +
        domainScore * weights.domain_expertise +
        availabilityScore * weights.availability) /
      totalWeight
    ).toFixed(1)
  );

  let matchTier = 'Low Match';
  if (overallScore >= 85) matchTier = 'Excellent Match';
  else if (overallScore >= 72) matchTier = 'Strong Match';
  else if (overallScore >= 55) matchTier = 'Moderate Match';

  // Build transparent, human-readable explanation
  const explanationParts: string[] = [];
  if (exactMatches.length > 0) {
    explanationParts.push(
      `Meets required proficiency on ${exactMatches.map((m) => `${m.skillName} (${m.employeeLevel})`).join(', ')}.`
    );
  }
  if (relatedMatches.length > 0) {
    explanationParts.push(
      `Holds transferable skills for ${relatedMatches
        .map((m) => `${m.skillName} via ${m.matchedVia} (${Math.round(m.similarityCredit * 100)}% similarity)`)
        .join(', ')}.`
    );
  }
  if (insufficientSkills.length > 0) {
    explanationParts.push(
      `Proficiency gap detected on ${insufficientSkills
        .map((m) => `${m.skillName}: has ${m.employeeLevel}, requires ${m.requiredLevel}`)
        .join('; ')}.`
    );
  }
  if (missingSkills.length > 0) {
    const perSkillPenalty = Number(((1 / reqCount) * weights.skill_similarity + (1 / reqCount) * weights.proficiency_match).toFixed(1));
    explanationParts.push(
      `Missing ${missingSkills.map((m) => `${m.skillName} (${m.requiredLevel})`).join(', ')} — missing skills receive zero exact credit, reducing overall compatibility by ~${(perSkillPenalty * missingSkills.length).toFixed(1)} points.`
    );
  }
  if (employee.availability_status === 'Allocated' || workload >= 85) {
    explanationParts.push(`Currently allocated at ${workload}% workload — cannot be assigned without releasing existing capacity.`);
  } else if (employee.availability_status === 'Available') {
    explanationParts.push(`Available for immediate staffing (${100 - workload}% remaining capacity).`);
  }

  return {
    project,
    employee,
    overallScore,
    skillSimilarityScore,
    proficiencyScore,
    experienceScore,
    domainScore,
    availabilityScore,
    matchTier,
    exactMatches,
    relatedMatches,
    missingSkills,
    insufficientSkills,
    explanation: explanationParts.join(' '),
  };
}

export async function runProjectMatching(projectId: number, useGeminiEnhancement = false) {
  const weights = getScoringWeights();
  const employees = db.prepare('SELECT id FROM employees').all() as Array<{ id: number }>;

  const evaluations = employees.map((emp) =>
    evaluateEmployeeForProject(projectId, emp.id, weights)
  );

  evaluations.sort((a, b) => b.overallScore - a.overallScore);

  // Optional Gemini enhancement (with guaranteed deterministic fallback)
  let aiSummaries: Record<number, string> = {};
  if (useGeminiEnhancement && process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const topCandidates = evaluations.slice(0, 5).map((ev, idx) => ({
        rank: idx + 1,
        employeeId: ev.employee.id,
        name: ev.employee.name,
        overallScore: ev.overallScore,
        exactMatches: ev.exactMatches.map((m) => m.skillName),
        relatedMatches: ev.relatedMatches.map((m) => `${m.skillName} via ${m.matchedVia}`),
        insufficientSkills: ev.insufficientSkills.map((m) => `${m.skillName} (${m.employeeLevel} vs ${m.requiredLevel})`),
        missingSkills: ev.missingSkills.map((m) => m.skillName),
        availability: ev.employee.availability_status,
      }));
      const proj = evaluations[0]?.project;
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are an enterprise engineering staffing advisor. For project "${proj?.name}" (${proj?.domain_expertise}), provide a concise 1-sentence executive staffing recommendation for each candidate JSON below. Return valid JSON array of { "employeeId": number, "summary": string }.\n${JSON.stringify(topCandidates)}`,
        config: { responseMimeType: 'application/json' },
      });
      const parsed = JSON.parse((response.text || '[]').trim());
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.employeeId && item?.summary) {
            aiSummaries[Number(item.employeeId)] = String(item.summary);
          }
        }
      }
    } catch {
      // Rule-based deterministic engine remains unaffected if Gemini API is unavailable
    }
  }

  const upsertResult = db.prepare(`
    INSERT INTO matching_results (
      project_id, employee_id, overall_score, skill_similarity_score, proficiency_score,
      experience_score, domain_score, availability_score, match_tier,
      exact_matches_json, related_matches_json, missing_skills_json, insufficient_skills_json,
      explanation, ai_summary, evaluated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(project_id, employee_id) DO UPDATE SET
      overall_score = excluded.overall_score,
      skill_similarity_score = excluded.skill_similarity_score,
      proficiency_score = excluded.proficiency_score,
      experience_score = excluded.experience_score,
      domain_score = excluded.domain_score,
      availability_score = excluded.availability_score,
      match_tier = excluded.match_tier,
      exact_matches_json = excluded.exact_matches_json,
      related_matches_json = excluded.related_matches_json,
      missing_skills_json = excluded.missing_skills_json,
      insufficient_skills_json = excluded.insufficient_skills_json,
      explanation = excluded.explanation,
      ai_summary = COALESCE(excluded.ai_summary, matching_results.ai_summary),
      evaluated_at = datetime('now'),
      updated_at = datetime('now')
  `);

  const upsertRank = db.prepare(`
    INSERT INTO employee_rankings (project_id, employee_id, rank_position, match_score, status_label, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(project_id, employee_id) DO UPDATE SET
      rank_position = excluded.rank_position,
      match_score = excluded.match_score,
      status_label = excluded.status_label,
      updated_at = datetime('now')
  `);

  const upsertGap = db.prepare(`
    INSERT INTO skill_gaps (
      project_id, employee_id, skill_id, required_level, current_level, gap_type, gap_severity, recommendation_note, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(project_id, employee_id, skill_id) DO UPDATE SET
      required_level = excluded.required_level,
      current_level = excluded.current_level,
      gap_type = excluded.gap_type,
      gap_severity = excluded.gap_severity,
      recommendation_note = excluded.recommendation_note,
      updated_at = datetime('now')
  `);

  const transaction = db.transaction(() => {
    evaluations.forEach((ev, index) => {
      upsertResult.run(
        projectId,
        ev.employee.id,
        ev.overallScore,
        ev.skillSimilarityScore,
        ev.proficiencyScore,
        ev.experienceScore,
        ev.domainScore,
        ev.availabilityScore,
        ev.matchTier,
        JSON.stringify(ev.exactMatches),
        JSON.stringify(ev.relatedMatches),
        JSON.stringify(ev.missingSkills),
        JSON.stringify(ev.insufficientSkills),
        ev.explanation,
        aiSummaries[ev.employee.id] || null
      );

      upsertRank.run(projectId, ev.employee.id, index + 1, ev.overallScore, ev.matchTier);

      for (const m of ev.exactMatches) {
        upsertGap.run(
          projectId,
          ev.employee.id,
          m.skillId,
          m.requiredLevel,
          m.employeeLevel,
          'Matched',
          0,
          `${m.skillName}: Skill matched (${m.employeeLevel} meets ${m.requiredLevel}).`
        );
      }
      for (const m of ev.insufficientSkills) {
        const diff = PROF_RANK[m.requiredLevel] - PROF_RANK[m.employeeLevel!];
        upsertGap.run(
          projectId,
          ev.employee.id,
          m.skillId,
          m.requiredLevel,
          m.employeeLevel,
          'Proficiency Gap',
          diff * 30,
          `${m.skillName}: Proficiency gap detected (${m.employeeLevel} vs ${m.requiredLevel}). Assign an advanced workshop or practical project.`
        );
      }
      for (const m of ev.missingSkills) {
        upsertGap.run(
          projectId,
          ev.employee.id,
          m.skillId,
          m.requiredLevel,
          'None',
          'Missing',
          PROF_RANK[m.requiredLevel] * 25,
          `${m.skillName}: Missing required skill (${m.requiredLevel}). Enroll in foundational + applied track.`
        );
      }
      for (const m of ev.relatedMatches) {
        upsertGap.run(
          projectId,
          ev.employee.id,
          m.skillId,
          m.requiredLevel,
          `Transferable: ${m.matchedVia} (${m.employeeLevel})`,
          'Missing',
          40,
          `${m.skillName}: Not directly held, though ${m.matchedVia} provides ${Math.round(m.similarityCredit * 100)}% transferable overlap.`
        );
      }
    });
  });

  transaction();
  return getProjectMatchResults(projectId);
}

export function getProjectMatchResults(projectId: number) {
  const rows = db
    .prepare(
      `SELECT mr.*, er.rank_position, er.status_label,
              e.employee_code, e.name, e.email, e.designation, e.years_experience,
              e.domain_expertise, e.availability_status, e.workload_percent, e.current_project, e.avatar_url,
              d.name as department_name, d.id as department_id
       FROM matching_results mr
       JOIN employees e ON e.id = mr.employee_id
       JOIN departments d ON d.id = e.department_id
       LEFT JOIN employee_rankings er ON er.project_id = mr.project_id AND er.employee_id = mr.employee_id
       WHERE mr.project_id = ?
       ORDER BY mr.overall_score DESC, er.rank_position ASC`
    )
    .all(projectId) as any[];

  return rows.map((r) => ({
    ...r,
    exact_matches: JSON.parse(r.exact_matches_json || '[]'),
    related_matches: JSON.parse(r.related_matches_json || '[]'),
    missing_skills: JSON.parse(r.missing_skills_json || '[]'),
    insufficient_skills: JSON.parse(r.insufficient_skills_json || '[]'),
  }));
}

export function findAlternativeProjectsForEmployee(employeeId: number, excludeProjectId?: number | null) {
  const weights = getScoringWeights();
  const projects = db.prepare('SELECT id, name, status FROM projects').all() as Array<{
    id: number;
    name: string;
    status: string;
  }>;

  const alternatives: Array<{ projectId: number; projectName: string; matchScore: number; matchTier: string }> = [];
  for (const p of projects) {
    if (excludeProjectId && p.id === excludeProjectId) continue;
    const ev = evaluateEmployeeForProject(p.id, employeeId, weights);
    if (ev.overallScore >= 65) {
      alternatives.push({
        projectId: p.id,
        projectName: p.name,
        matchScore: ev.overallScore,
        matchTier: ev.matchTier,
      });
    }
  }
  alternatives.sort((a, b) => b.matchScore - a.matchScore);
  return alternatives;
}
