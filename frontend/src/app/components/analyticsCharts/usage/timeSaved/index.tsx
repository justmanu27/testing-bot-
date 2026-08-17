import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import moment from "moment";
import { UsageTimeSavedEntry } from "../../../../../utils/typesInterface";

interface TimeSavedProps {
  data: UsageTimeSavedEntry[];
  yearly_formatter?: boolean;
}

const TimeSavedChart: React.FC<TimeSavedProps> = ({ data, yearly_formatter }) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: "Time Saved",
      data: [],
      color: "#ffe7bc",
      type: 'area'
    },
    {
      name: "Time Saved (Forecast)",
      data: [],
      color: "#ffe7bc",
      type: 'line'
    }
  ]);

  const xAxisFormatter = (value: string) => {
    if (yearly_formatter) {
      return moment.utc(value).format("MMM\u00A0D,\u00A0YYYY")
    }
    return moment.utc(value).format("MMM\u00A0D");
  }

  useEffect(() => {
    setOptions(prevOptions => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        labels: {
          formatter: xAxisFormatter,
        }
      }
    }))
  }, [yearly_formatter])

  useEffect(() => {
    // Create actual data array (solid line)
    const actualData = data.map((item) =>
      item.is_forecasted ? null : item.time_saved
    );

    // Create forecast data array (dashed line)
    const forecastData = data.map((item) => item.time_saved);

    // Convert max value to hours and round up to next multiple of 5
    const maxHours = Math.ceil(Math.max(...data.map(item => item.time_saved)) / 60);
    const roundedMaxHours = Math.ceil(maxHours / 20) * 20;
    const maxValue = roundedMaxHours * 60;

    setSeries([
      {
        name: "Time Saved",
        data: actualData,
        color: "#ffe7bc",
        type: 'area'
      },
      {
        name: "Time Saved (Forecast)",
        data: forecastData,
        color: "#ffe7bc",
        type: 'area'
      }
    ]);

    setOptions(prevOptions => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: data.map(item => item.timestamp)
      },
      yaxis: {
        ...prevOptions.yaxis,
        max: maxValue,
        tickAmount: 4,
        min: 0,
        labels: {
          formatter: function (value: number): string {
            const hours = Math.floor(value / 60);
            return `${hours.toLocaleString()}h`;
          }
        }
      },
    }));
  }, [data]);

  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "area",
      toolbar: {
        show: false
      },
      parentHeightOffset: 0,
      sparkline: {
        enabled: false
      },
      background: '#ffffff',
      zoom: {
        enabled: false
      }
    },
    dataLabels: {
      enabled: false
    },
    theme: {
      mode: 'light'
    },
    grid: {
      padding: {
        left: 10,
        right: 10,
        top: 0,
        bottom: -20
      }
    },
    stroke: {
      curve: 'smooth',
      width: [6, 6],
      dashArray: [0, 6]
    },
    xaxis: {
      labels: {
        formatter: xAxisFormatter,
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
        rotateAlways: false,
        hideOverlappingLabels: true,
        showDuplicates: false,
        maxHeight: 120,
        offsetY: 2,
      },
      tickPlacement: 'on',
      tickAmount: 5,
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
          const hours = Math.floor(value / 60);
          const minutes = Math.round(value % 60);
          return minutes === 0 ? `${hours.toLocaleString()}h` : `${hours.toLocaleString()}h ${minutes.toLocaleString()}m`;
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      }
    },
    colors: ['#ffe7bc', '#ffe7bc'],
    fill: {
      type: ['solid', 'gradient'],
      opacity: [1, 1],
      gradient: {
        shade: 'light',
        type: 'vertical',
        shadeIntensity: 0.5,
        opacityFrom: 0,
        opacityTo: 0.9,
      }
    },
    tooltip: {
      enabled: true,
      shared: true,
      followCursor: true,
      fixed: {
        enabled: false
      },
      x: {
        show: false
      },
      marker: {
        show: false
      },
      items: {
        display: 'none'
      },
      custom: function ({ series, seriesIndex, dataPointIndex, w }) {
        const actualValue = w.config.series[0].data[dataPointIndex];
        const forecastValue = w.config.series[1].data[dataPointIndex];

        const formatTime = (minutes: number) => {
          const hours = Math.floor(minutes / 60);
          const mins = Math.round(minutes % 60);
          return mins === 0 ? `${hours.toLocaleString()}h` : `${hours.toLocaleString()}h ${mins.toLocaleString()}m`;
        };

        return '<div class="apexcharts-tooltip-box px-4 py-2">' +
          '<span>' + formatTime(actualValue || forecastValue) + '</span>' +
          '</div>';
      },
      style: {
        fontFamily: "Poppins",
      },
    },
    legend: {
      show: false // Hide the legend since it's the same series
    },
  });

  return (
    <div className="w-full">
      <Chart
        options={options}
        series={series}
        type="area"
        height={200} // Reduced from 220 to 200
      />
    </div>
  );
};

export default TimeSavedChart;