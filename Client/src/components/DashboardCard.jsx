import React, { useEffect, useMemo } from "react";
import TotalTask from "../utils/TotalTask";
import DoneTask from "../utils/DoneTask";
import NotDoneTask from "../utils/NotDoneTask";
import TotalUser from "../utils/TotalUser";
import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import { useDispatch, useSelector } from "react-redux";
import { fetchAllTasks } from "../features/slices/taskSlice.js";

ChartJS.register(ArcElement, Tooltip, Legend, Title);

const DashboardCard = () => {
  const dispatch = useDispatch();
  const { allTasks, loading, error } = useSelector((state) => state.tasks);
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const currentUserId = user?.id || user?._id;
  const accountType = user?.accountType;
  const isPrivilegedUser = ["superAdmin", "admin", "HR", "Operations", "AM"].includes(
    accountType
  );

  useEffect(() => {
    dispatch(fetchAllTasks({}));
  }, [dispatch]);

  const { totalTasks, doneTasks, notDoneTasks } = useMemo(() => {
    const taskList = Array.isArray(allTasks) ? allTasks : [];
    const total = taskList.length;
    const done = taskList.filter((task) => {
      if (isPrivilegedUser) {
        return (task.doneEmployees || []).length > 0 ;
      }
      return (task.doneEmployees || []).some(
        (emp) => String(emp?._id || emp?.id) === String(currentUserId)
      );
    }).length;
    const notDone = Math.max(total - done, 0);

    return { totalTasks: total, doneTasks: done, notDoneTasks: notDone };
  }, [allTasks, currentUserId, isPrivilegedUser]);

  const chartData = useMemo(
    () => ({
      labels: ["Completed", "Remaining"],
      datasets: [
        {
          data: [doneTasks, notDoneTasks],
          backgroundColor: ["#2563eb", "#bfdbfe"],
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      ],
    }),
    [doneTasks, notDoneTasks]
  );

  const centerTextPlugin = useMemo(
    () => ({
      id: "centerText",
      afterDraw: (chart) => {
        const {
          ctx,
          chartArea: { left, top, right, bottom },
        } = chart;
        const total = chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
        const percentage =
          total > 0 ? ((chart.data.datasets[0].data[0] / total) * 100).toFixed(0) : 0;

        const centerX = (left + right) / 2;
        const centerY = (top + bottom) / 2;

        ctx.save();

        ctx.font = "600 32px Outfit";
        ctx.fillStyle = "#1d4ed8";
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(`${percentage}%`, centerX, centerY);

        ctx.font = "500 13px Outfit";
        ctx.fillStyle = "#64748b";
        ctx.textBaseline = "alphabetic";
        ctx.fillText("Completed", centerX, centerY + 25);

        ctx.restore();
      },
    }),
    []
  );

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            padding: 20,
            usePointStyle: true,
            color: "#334155",
          },
        },
        title: {
          display: true,
          text: "Task Completion Rate",
          font: {
            size: 16,
          },
          color: "#0f172a",
        },
        tooltip: {
          callbacks: {
            label: function (context) {
              const label = context.label || "";
              const value = context.parsed;
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
              return `${label}: ${value} (${percentage}%)`;
            },
          },
        },
      },
      cutout: "62%",
    }),
    []
  );

  return (
    <div className="relative min-h-screen bg-slate-50 p-6">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Playfair+Display:wght@600&display=swap');
      `}</style>
      <div className="absolute inset-0 bg-[radial-gradient(55%_45%_at_15%_10%,rgba(37,99,235,0.14),rgba(248,250,252,0))]" />
      <div className="absolute inset-0 bg-[radial-gradient(40%_40%_at_85%_10%,rgba(56,189,248,0.12),rgba(248,250,252,0))]" />

      <div className="relative" style={{ fontFamily: "'Outfit', system-ui, sans-serif" }}>
        <div className="mb-6">
          <p className="text-xs uppercase tracking-[0.35em] text-slate-500">Overview</p>
          <h2
            className="mt-2 text-3xl font-semibold text-slate-900"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Dashboard Snapshot
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <TotalTask />
          <DoneTask />
          <NotDoneTask />
          <TotalUser />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-3xl border border-slate-200 bg-white shadow-sm p-6">
            <div className="h-72">
              <Doughnut data={chartData} options={chartOptions} plugins={[centerTextPlugin]} />
            </div>
            <div className="mt-4 text-center text-sm text-slate-600">
              {loading ? (
                <p>Loading tasks...</p>
              ) : error ? (
                <p className="text-rose-600">Failed to load task data</p>
              ) : (
                <p>{doneTasks} completed - {notDoneTasks} remaining</p>
              )}
            </div>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white shadow-sm p-6">
            <h3 className="text-lg font-semibold mb-4 text-slate-900">Remarks</h3>
            <div className="space-y-4">
              <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-slate-600">
                In progress...
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardCard;

