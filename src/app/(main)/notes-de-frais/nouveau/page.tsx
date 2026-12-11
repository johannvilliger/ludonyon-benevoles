import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { createExpenseReport } from "@/lib/actions/expenseReports";
import PagesCapture from "@/components/expenseReports/PagesCapture";
import SaveButton from "@/components/SaveButton";

const CHAMP =
  "mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-blue focus:outline-none focus:ring-1 focus:ring-brand-blue";

export default async function NouvelleNoteDeFraisPage() {
  const user = await requireUser();

  // Un membre du comité peut envoyer pour quelqu'un d'autre — tout le
  // monde envoie pour soi-même sinon (voir createExpenseReport).
  const autresBenevoles =
    user.role === "COMITE"
      ? await prisma.user.findMany({
          where: { active: true, id: { not: user.id } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : [];

  return (
    <div className="max-w-md">
      <Link href="/notes-de-frais" className="text-sm text-brand-blue hover:underline">
        ← Retour aux notes de frais
      </Link>
      <h1 className="mt-2 text-2xl font-semibold text-stone-900">Nouveau dossier</h1>

      <form action={createExpenseReport} className="mt-4 space-y-4">
        {autresBenevoles.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-stone-700">Pour</label>
            <select name="pourUserId" defaultValue={user.id} className={CHAMP}>
              <option value={user.id}>Moi-même ({user.name})</option>
              {autresBenevoles.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-stone-700">Motif</label>
          <input
            type="text"
            name="motif"
            required
            maxLength={200}
            placeholder="Ex. essence trajet animation, matériel d'atelier…"
            className={CHAMP}
          />
        </div>

        <div className="flex gap-3">
          <div className="flex-1">
            <label className="block text-sm font-medium text-stone-700">Montant (CHF)</label>
            <input
              type="number"
              name="montant"
              required
              min="0.01"
              step="0.05"
              className={CHAMP}
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-stone-700">
              Date de la dépense <span className="font-normal text-stone-400">(facultatif)</span>
            </label>
            <input type="date" name="depenseDate" className={CHAMP} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Note <span className="font-normal text-stone-400">(facultatif)</span>
          </label>
          <textarea name="note" rows={2} maxLength={2000} className={CHAMP} />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">Justificatifs</label>
          <div className="mt-1">
            <PagesCapture name="fichiers" />
          </div>
        </div>

        <SaveButton className="rounded-lg border-2 border-black bg-brand-yellow px-4 py-2 text-sm font-semibold text-black transition hover:bg-brand-yellow-dark disabled:opacity-60">
          Envoyer le dossier
        </SaveButton>
      </form>
    </div>
  );
}
