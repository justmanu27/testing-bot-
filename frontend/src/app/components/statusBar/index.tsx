const StatusBar = ({
  status,
  passRate,
  statusInfo,
  completedCount,
  totalCount,
  shortened
}: {
  status?: string,
  passRate?: number,
  statusInfo?: string,
  completedCount?: number,
  totalCount?: number,
  shortened?: boolean
}) => {
  return (
    <div className="ml-auto whitespace-nowrap text-xs xl:text-sm font-semibold text-black">
      {status == "Pass" && (
        <div className="bg-successLight border border-success px-2 py-1 rounded-lg">
          {status}
        </div>
      )}
      {(status == "Error" || status == "Fail") && (
        <div className="bg-dangerLight border border-danger px-2 py-1 rounded-lg">
          {status}
        </div>
      )}
      {status == "Mixed" && (
        <div className="bg-warningLight border border-warning px-2 py-1 rounded-lg">
          {status} ({Math.round((passRate || 0) * 100)}%{shortened ? "" : " pass rate"})
        </div>
      )}
      {status === "Running" && (
        (completedCount && totalCount) ? (
          <>
            <div
              className="bg-[#D6E6F7] border border-[#388AEB] px-2 py-1 rounded-lg"
              style={{
                background: `linear-gradient(to right, rgba(56, 138, 235, 0.3) ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%, #D6E6F7 ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%)`
              }}
            >
              <span className="hidden 2xl:inline">
                {status} - {Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}% complete ({completedCount} / {totalCount} Evaluations)
              </span>
              <span className="2xl:hidden">
                {status} ({Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%{shortened ? "" : " complete"})
              </span>
            </div>
          </>
        ) : (
          <div
            className="bg-[#D6E6F7] border border-[#388AEB] px-2 py-1 rounded-lg"
            style={{
              background: `linear-gradient(to right, rgba(56, 138, 235, 0.3) ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%, #D6E6F7 ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%)`
            }}
          >
            {status} ({Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}% complete)
          </div>
        )
      )}
      {status === "Evaluating" && (
        (completedCount && totalCount) ? (
          <>
            <div
              className="bg-[#D6E6F7] border border-[#388AEB] px-2 py-1 rounded-lg"
              style={{
                background: `linear-gradient(to right, rgba(56, 138, 235, 0.3) ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%, #D6E6F7 ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%)`
              }}
            >
              <span className="hidden 2xl:inline">
                {status} - {Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}% complete
              </span>
              <span className="2xl:hidden">
                {status} ({Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%{shortened ? "" : " complete"})
              </span>
            </div>
          </>
        ) : (
          <div
            className="bg-[#D6E6F7] border border-[#388AEB] px-2 py-1 rounded-lg"
            style={{
              background: `linear-gradient(to right, rgba(56, 138, 235, 0.3) ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%, #D6E6F7 ${Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}%)`
            }}
          >
            {status} ({Math.min(parseFloat(statusInfo || "0") * 100, 99).toFixed(0)}% complete)
          </div>
        )
      )}
      {status == "Stopped" && (
        <div className="bg-[#f0f0f0] border border-black/60 px-2 py-1 rounded-lg">
          {status}
        </div>
      )}
    </div>
  )
}

export default StatusBar;