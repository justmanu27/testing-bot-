import React, { useEffect, useState } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { PerformanceChartDataType } from "../../../../../utils/typesInterface";
import moment from "moment";

interface HighBoxPlotChartProps {
  highBoxPlotData: PerformanceChartDataType | null;
}

const HighBoxPlotChart: React.FC<HighBoxPlotChartProps> = ({
  highBoxPlotData,
}) => {
  const [series, setSeries] = useState<ApexAxisChartSeries>([]);

  useEffect(() => {
    if (highBoxPlotData) {
      const reversed_boxes = highBoxPlotData.boxes.reverse();
      // ensure that the categories are unique
      const categories = reversed_boxes.map((item, index, array) => {
        const name = item.suite_run_name;
        const previousOccurrences = array
          .slice(0, index)
          .filter(prev => prev.suite_run_name === name).length;
        return previousOccurrences > 0 ? `${name} (${previousOccurrences})` : name;
      });

      // create series data with matching category names
      const seriesData = reversed_boxes.map((item, index) => ({
        x: categories[index], // Use the same category name with duplicate handling
        y: item.values.map((value) => value.toFixed(1)),
      }));

      const boxPlotSeries = {
        type: "boxPlot",
        name: "box",
        data: seriesData,
      };
      setSeries([boxPlotSeries]);

      const maxYValue = Math.ceil(Math.max(
        ...reversed_boxes.flatMap((item) => [...item.values]), 10
      ) / 10) * 10;

      setOptions((prevOptions) => ({
        ...prevOptions,
        xaxis: {
          ...prevOptions.xaxis,
          categories: categories,
        },
        yaxis: {
          ...prevOptions.yaxis,
          max: maxYValue,
        },
        title: {
          text: "Chatbot Response Times",
          align: "center",
          style: {
            fontSize: "14px",
            fontWeight: "500",
            fontFamily: "Poppins",
            color: "text-black",
          },
        },
      }));
    }
  }, [highBoxPlotData]);

  const [options, setOptions] = useState<ApexOptions>({
    chart: {
      zoom: {
        enabled: false,
      },
      toolbar: {
        show: true,
        tools: {
          download: true,
        }
      }
    },
    colors: ["transparent", "transparent"],
    xaxis: {
      type: "category",
      categories: [],
      labels: {
        trim: false,
        rotate: -45,
        hideOverlappingLabels: false,
        offsetY: 5,
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
        formatter: function (value: string): string {
          if (!value) {
            return "";
          }

          if (moment(value, moment.ISO_8601, true).isValid()) {
            return moment.utc(value).local().format("MMM DD");
          }
          return value.length > 6 ? value.substring(0, 3) + "..." : value;
        },
        showDuplicates: true,
      },
      tickPlacement: 'on',
      axisBorder: {
        show: true
      },
      axisTicks: {
        show: true
      },
    },
    yaxis: {
      title: {
        text: "Test Execution Time (sec)",
        style: {
          color: "text-black",
          fontWeight: "font-normal",
          fontFamily: "Poppins",
        },
      },
      min: 0,
      max: 60,
      labels: {
        formatter: function (val: number) {
          return Math.round(val).toString();
        },
        style: {
          fontSize: "11px",
          fontFamily: "Poppins",
        },
      },
    },
    plotOptions: {
      boxPlot: {
        colors: {
          upper: "transparent",
          lower: "transparent",
        },
      },
    },
    tooltip: {
      enabled: true,
      shared: false,
      intersect: true,
      style: {
        fontFamily: "Poppins",
      }
    },
    legend: {
      show: false,
    },
  });

  return (
    <div className="w-full">
      <div className="chart">
        <Chart options={options} series={series} type="boxPlot" height={260} />
      </div>
    </div>
  );
};

export default HighBoxPlotChart;
