import type { Metadata } from "next";

// Where "Quick exit" lands. Deliberately ordinary: no Baton name, logo or colours.
export const metadata: Metadata = { title: "Central Library: opening hours" };

const HOURS = [
  ["Monday to Friday", "8:00 am – 10:00 pm"],
  ["Saturday", "9:00 am – 6:00 pm"],
  ["Sunday", "10:00 am – 4:00 pm"],
  ["Exam weeks", "Open 24 hours (reading hall only)"],
];

export default function LibraryPage() {
  return (
    <main className="mx-auto w-full max-w-2xl bg-white px-5 py-8 font-serif text-[#222]">
      <p className="text-sm uppercase tracking-widest text-[#666]">Central Library</p>
      <h1 className="mt-1 text-3xl">Opening hours</h1>
      <table className="mt-6 w-full border-collapse text-left">
        <tbody>
          {HOURS.map(([d, h]) => (
            <tr key={d} className="border-b border-[#ddd]">
              <th className="py-2 pr-4 font-normal">{d}</th>
              <td className="py-2">{h}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-8 text-xl">Borrowing</h2>
      <p className="mt-2 leading-relaxed">
        Students may borrow up to six books for 14 days. Reference books and journals are for reading in the library
        only. Renew at the issue desk or from the catalogue terminals on the ground floor.
      </p>
      <h2 className="mt-6 text-xl">Quiet floors</h2>
      <p className="mt-2 leading-relaxed">
        The second and third floors are silent study areas. Group discussion rooms on the first floor can be booked at
        the issue desk for up to two hours.
      </p>
    </main>
  );
}
