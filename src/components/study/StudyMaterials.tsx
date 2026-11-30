import { useState } from "react";
import { Link } from "react-router-dom";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { BookOpen, ChevronRight, ExternalLink } from "lucide-react";
import { CS101_FIRST_SESSION, CS101_SESSION_LINKS, FOUNDATIONS_GUIDE, STUDY_MATERIALS } from "@/lib/study-materials";

type MaterialLinks = readonly (readonly [label: string, url: string])[];

function SourceLinks({ links }: { links: MaterialLinks }) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <ul className="space-y-2">
        {links.map(([label, url]) => (
          <li key={url}>
            <a
              className="inline-flex items-baseline gap-2 break-words text-sm text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
              href={url}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => {
                if (!isTauri()) return;
                event.preventDefault();
                setFailed(false);
                void openUrl(url).catch(() => setFailed(true));
              }}
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0 self-center" aria-hidden />
              {label}
            </a>
          </li>
        ))}
      </ul>
      {failed && <p role="alert" className="mt-2 text-sm text-destructive">O navegador não abriu. Copie o endereço do link e abra-o manualmente.</p>}
    </>
  );
}

export function StudyMaterials({ code, name }: { code?: string; name?: string }) {
  const materials = code ? STUDY_MATERIALS[code] : undefined;
  const guide = code ? FOUNDATIONS_GUIDE[code] : undefined;
  return (
    <aside aria-labelledby="study-materials-title" className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
      <header>
        <h2 id="study-materials-title" className="flex items-center gap-2 font-semibold">
          <BookOpen className="h-4 w-4 text-primary" aria-hidden /> Materiais de estudo
        </h2>
        {name && <p className="mt-1.5 text-sm text-muted-foreground">{name}</p>}
      </header>
      {materials ? (
        <>
          <section className="space-y-1.5">
            <h3 className="text-sm font-medium">O que estudar</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{materials.summary}</p>
          </section>
          <section className="space-y-2">
            <h3 className="text-sm font-medium">Onde estudar</h3>
            <SourceLinks links={materials.sources} />
          </section>
          {code === "CS101" && (
            <details className="group border-t border-border pt-3">
              <summary className="flex cursor-pointer items-center gap-2 rounded text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-4 w-4 shrink-0 group-open:rotate-90" aria-hidden /> Primeira sessão · 2h
              </summary>
              <ol className="my-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                {CS101_FIRST_SESSION.map(({ task, minutes }) => (
                  <li key={task}><span className="font-medium text-foreground">{minutes} min</span> · {task}</li>
                ))}
              </ol>
              <SourceLinks links={CS101_SESSION_LINKS} />
            </details>
          )}
          {guide && (
            <details className="group border-t border-border pt-3">
              <summary className="flex cursor-pointer items-center gap-2 rounded text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-4 w-4 shrink-0 group-open:rotate-90" aria-hidden /> Roteiro da disciplina
              </summary>
              <ol className="my-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                {guide.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <h3 className="text-sm font-medium">Prática</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{guide.practice}</p>
            </details>
          )}
        </>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            {name ? "Esta disciplina ainda não tem material no catálogo Sigma2.0." : "Selecione uma disciplina no cronômetro ou abra uma pela grade."}
          </p>
          <Link className="text-primary underline underline-offset-4" to="/knowledge">Ver grade de Programação</Link>
        </div>
      )}
    </aside>
  );
}
