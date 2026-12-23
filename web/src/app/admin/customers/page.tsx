import { fmtDay } from "@/components/job-status";
import { Panel, PanelEmpty } from "@/components/ui/panel";
import { requireAdmin, type AdminCustomer } from "@/lib/admin";
import { AdminShell } from "../admin-shell";

export const metadata = { title: "Admin customers" };
export const instant = false;

export default async function CustomersPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_customers");
  if (error) throw new Error(`Loading customers failed: ${error.message}`);
  const customers = (data ?? []) as AdminCustomer[];
  return (
    <AdminShell>
      <div className="flex flex-col gap-6">
        <h1 className="display text-[48px]">Customers</h1>
        <Panel label="Customers" className="overflow-x-auto">
          {customers.length ? (
            <table className="w-full min-w-[860px] text-left text-[15px]">
              <thead className="text-[13px] text-ink-2">
                <tr>{["Company", "Contact", "Does", "Jobs", "Paid", "Ready to file?", "Joined"].map((h) => <th key={h} scope="col" className="px-5 py-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const missing = [!c.authorized_at && "permission", !c.has_license && "license"].filter(Boolean).join(" and ");
                  return (
                    <tr key={c.id} className="border-t border-line align-top">
                      <th scope="row" className="px-5 py-4 font-semibold">{c.name}</th>
                      <td className="px-5 py-4"><span className="block">{c.qualifier_name}</span><span className="block text-sm text-ink-2">{c.phone}</span><span className="block text-sm text-ink-2">{c.email}</span></td>
                      <td className="px-5 py-4 text-sm">{c.trades.join(", ")}</td>
                      <td className="num px-5 py-4 whitespace-nowrap">{c.open_jobs} open, {c.all_jobs} in all</td>
                      <td className="num px-5 py-4">{c.paid_jobs}</td>
                      <td className="px-5 py-4">{missing ? <span className="text-eng-ink">Needs {missing}</span> : "Yes"}</td>
                      <td className="num px-5 py-4 text-sm whitespace-nowrap text-ink-2">{fmtDay(c.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="pt-6"><PanelEmpty>Nobody has signed up yet.</PanelEmpty></div>
          )}
        </Panel>
      </div>
    </AdminShell>
  );
}
