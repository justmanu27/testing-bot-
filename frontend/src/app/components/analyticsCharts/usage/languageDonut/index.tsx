import React, { useEffect, useRef } from "react";
import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";

interface LanguageDonutProps {
  languages: string[];
  evaluation_counts: number[];
}

const LanguageDonut: React.FC<LanguageDonutProps> = ({ languages, evaluation_counts }) => {
  const chartRef = useRef<any>(null);
  const legendRef = useRef<HTMLDivElement>(null);

  // Sort the data by creating pairs and sorting them
  const sortedData = languages
    .map((lang, index) => ({
      language: lang,
      count: evaluation_counts[index]
    }))
    .sort((a, b) => b.count - a.count);

  // Extract sorted arrays
  const sortedLanguages = sortedData.map(item => item.language);
  const sortedCounts = sortedData.map(item => item.count);

  const options: ApexOptions = {
    chart: {
      type: "donut",
      toolbar: {
        show: false
      },
      background: '#ffffff',
      animations: {
        enabled: false
      }
    },
    labels: sortedLanguages,
    dataLabels: {
      enabled: true,
      formatter: function (val: number, opts) {
        const percent = val;
        return percent >= 5 ? percent.toFixed(1) + '%' : '';
      },
      style: {
        fontSize: '14px',
        fontFamily: 'Poppins',
      },
    },
    legend: {
      show: false
    },
    tooltip: {
      enabled: true,
      y: {
        formatter: function (value: number) {
          const total = sortedCounts.reduce((sum, count) => sum + count, 0);
          const percent = ((value / total) * 100).toFixed(1);
          return `${value.toLocaleString()} Evaluations (${percent}%)`;
        }
      },
      style: {
        fontFamily: "Poppins",
      },
    },
    plotOptions: {
      pie: {
        donut: {
          size: '45%',
        }
      }
    },
    colors: [
      '#277da1',
      '#577590',
      '#4d908e',
      '#43aa8b',
      '#90be6d',
      '#f9c74f',
      '#f8961e',
      '#f9844a',
      '#f3722c',
      '#f94144',
      '#001219',
      '#005F73',
      '#0A9396',
      '#94D2BD',
      '#E9D8A6',
      '#EE9B00',
      '#CA6702',
      '#BB3E03',
      '#AE2012',
      '#9B2226',
    ],
  };

  useEffect(() => {
    if (chartRef.current && legendRef.current) {
      const colors = options.colors as string[];

      legendRef.current.innerHTML = sortedLanguages
        .map((label, index) => `
          <div class="inline-flex items-center mr-2 mt-3 cursor-pointer hover:opacity-80"
               data-series-index="${index}"
               onmouseover="window.dispatchEvent(new CustomEvent('legendHover', {detail: ${index}}))"
               onmouseout="window.dispatchEvent(new CustomEvent('legendLeave', {detail: ${index}}))"
          >
            <div class="w-3 h-3 rounded-full mr-2" style="background-color: ${colors[index]}"></div>
            <span class="text-xs text-gray-700">${label}</span>
          </div>
        `)
        .join('');
    }
  }, [sortedLanguages, sortedCounts]);

  useEffect(() => {
    const handleHover = (e: CustomEvent) => {
      if (chartRef.current) {
        chartRef.current.chart.toggleDataPointSelection(e.detail);
      }
    };

    const handleLeave = (e: CustomEvent) => {
      if (chartRef.current) {
        chartRef.current.chart.toggleDataPointSelection(e.detail);
      }
    };

    window.addEventListener('legendHover', handleHover as EventListener);
    window.addEventListener('legendLeave', handleLeave as EventListener);

    return () => {
      window.removeEventListener('legendHover', handleHover as EventListener);
      window.removeEventListener('legendLeave', handleLeave as EventListener);
    };
  }, []);

  const series = sortedCounts;

  return (
    <div className="w-full">
      <Chart
        ref={chartRef}
        options={options}
        series={series}
        type="donut"
        height={450}
      />
      <div
        ref={legendRef}
        className="flex flex-wrap justify-center mt-4 px-4"
      />
    </div>
  );
};

export default LanguageDonut;
