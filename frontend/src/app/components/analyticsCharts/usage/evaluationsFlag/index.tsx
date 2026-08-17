import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import moment from "moment";
import { UsageEvaluationsFlagged } from "../../../../../utils/typesInterface";

interface EvaluationsFlagProps {
  data: UsageEvaluationsFlagged;
}

const EvaluationsFlagChart: React.FC<EvaluationsFlagProps> = ({ data }) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: "Evaluations Performed",
      data: [],
      color: "#A5B4FC", // Indigo-300 for performed
      type: 'line'
    },
    {
      name: "Evaluations Flagged",
      data: [],
      color: "#FCA5A5", // Red-300 for flagged
      type: 'line'
    }
  ]);

  useEffect(() => {
    // Calculate the maximum value from both series
    const maxPerformed = Math.max(...data.evaluations_performed);
    const maxFlagged = Math.max(...data.evaluations_flagged);
    const maxValue = Math.max(maxPerformed, maxFlagged);

    // Round up to nearest 1000
    const yaxisMax = Math.ceil(maxValue / 1000) * 1000;

    setSeries([
      {
        name: "Evaluations Performed",
        data: data.evaluations_performed,
        color: "#A5B4FC",
        type: 'line'
      },
      {
        name: "Evaluations Flagged",
        data: data.evaluations_flagged,
        color: "#FCA5A5",
        type: 'line'
      }
    ]);

    setOptions(prevOptions => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: data.categories,
        type: 'datetime'
      },
      yaxis: {
        ...prevOptions.yaxis,
        max: yaxisMax
      }
    }));
  }, [data]);

  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "line",
      toolbar: {
        show: false
      },
      parentHeightOffset: 0,
      sparkline: {
        enabled: false
      },
      background: '#ffffff',
    },
    theme: {
      mode: 'light'
    },
    grid: {
      padding: {
        left: 10,
        right: 10,
        top: 0,
        bottom: 0
      }
    },
    stroke: {
      curve: 'smooth',
      width: [3, 3]
    },
    xaxis: {
      type: 'datetime',
      labels: {
        formatter: function (value: string) {
          return moment.utc(value).local().format("MMM\u00A0D");
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
        rotateAlways: true,
        hideOverlappingLabels: true,
        showDuplicates: false,
        maxHeight: 120,
        offsetY: 2,
      },
      tickPlacement: 'on',
      tickAmount: 10,
      tooltip: {
        enabled: true,
        style: {
          fontFamily: 'Poppins',
        },
        offsetY: 0,
      }
    },
    yaxis: {
      min: 0,
      tickAmount: 4,
      labels: {
        formatter: function (value: number): string {
          return value.toLocaleString();
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      }
    },
    fill: {
      opacity: 1,
    },
    tooltip: {
      enabled: true,
      shared: true,
      followCursor: true,
      x: {
        format: 'MMM dd',
        show: true
      },
      y: {
        formatter: function (value: number) {
          return value.toLocaleString();
        }
      },
      style: {
        fontFamily: "Poppins",
      },
    },
    legend: {
      show: true,
      position: 'top',
      fontSize: '12px',
      fontFamily: 'Poppins',
    },
  });

  return (
    <div className="w-full">
      <Chart
        options={options}
        series={series}
        type="line"
        height={200} // Reduced from 220 to 200
      />
    </div>
  );
};

export default EvaluationsFlagChart;