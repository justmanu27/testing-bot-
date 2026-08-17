import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import moment from "moment";

interface UsageTestRunPerformProps { testRuns: string[]; }

const UsageTestRunPerformedChart: React.FC<UsageTestRunPerformProps> = ({ testRuns }) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([
    {
      name: "Test Runs Performed",
      data: [],
      color: "#ffe7bc",
    }
  ]);

  useEffect(() => {
    // Generate last 30 days as categories
    const categories: string[] = [];
    const dateCounts: Record<string, number> = {};
    for (let i = 0; i < 30; i++) {
      const date = moment().subtract(i, 'days').format('YYYY-MM-DD');
      categories.unshift(date);
      dateCounts[date] = 0;
    }

    // Count test runs per day
    testRuns.forEach(testRun => {
      const date = moment.utc(testRun).local().format('YYYY-MM-DD');
      if (dateCounts[date] !== undefined) {
        dateCounts[date]++;
      }
    });

    // Filter out zero-count days
    const filteredCategories: string[] = [];
    const filteredData: number[] = [];

    categories.forEach(date => {
      if (dateCounts[date] > 0) {
        filteredCategories.push(date);
        filteredData.push(dateCounts[date]);
      }
    });

    // Calculate the maximum value for y-axis (by rounding to nearest 50)
    const maxDataValue = Math.ceil(Math.max(...filteredData, 50) / 50) * 50;

    // Set series and options
    setSeries([
      {
        name: "Test Runs Performed",
        data: filteredData,
        color: "#ffe7bc",
      }
    ]);

    setOptions(prevOptions => ({
      ...prevOptions,
      xaxis: {
        ...prevOptions.xaxis,
        categories: filteredCategories
      },
      yaxis: {
        ...prevOptions.yaxis,
        max: maxDataValue
      }
    }));
  }, [testRuns]);


  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      type: "bar",
      toolbar: {
        show: true,
        tools: {
          download: true,
        }
      }
    },

    plotOptions: {
      bar: {
        borderRadiusApplication: "end",
        borderRadiusWhenStacked: "last",
        horizontal: false,
        columnWidth: "60%",
        // endingShape: "rounded",
        dataLabels: {
          position: "top", // top, center, bottom
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: function (val: number) {
        return `${val}`;
      },
      offsetY: -16,
      offsetX: 2,
      style: {
        fontSize: "10px",
        colors: ["text-black"],
        fontFamily: "Poppins",
      },
    },

    stroke: {
      show: true,
      width: 6,
      colors: ["transparent"],
    },
    title: {
      text: "Test Runs performed in last 30 days",
      align: "center",
      style: {
        fontSize: "14px",
        fontWeight: "500",
        fontFamily: "Poppins",
        color: "text-black",
      },
    },
    xaxis: {
      labels: {
        formatter: function (value: string): string {
          // don't do any UTC conversion here since already performed when formatting data
          return moment(value).format("MMM DD");
        },
        style: {
          fontSize: "11px", // Adjust the font size here
          fontFamily: "Poppins",
        },
      },
    },
    yaxis: {
      min: 0,
      tickAmount: 5, // Number of ticks including the max value
      title: {
        text: "Total Test Runs performed",
        style: {
          color: "text-black",
          fontWeight: "font-normal",
          fontFamily: "Poppins",
        },
      },
      labels: {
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
      style: {
        fontFamily: "Poppins",
      },
    },
    legend: {
      show: false,
    },
  });

  return (
    <div className="w-full ">
      <div className="chart">
        <Chart options={options} series={series} type="bar" height={220} />
      </div>
    </div>
  );
};

export default UsageTestRunPerformedChart;
