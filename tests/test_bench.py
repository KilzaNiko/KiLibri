import importlib.util
import json
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parents[1] / "kilibri" / "scripts" / "benchmark.py"
spec = importlib.util.spec_from_file_location("kilibri_benchmark", SCRIPT)
benchmark = importlib.util.module_from_spec(spec)
spec.loader.exec_module(benchmark)


class BenchmarkTests(unittest.TestCase):
    def test_percentile_interpolates(self):
        self.assertEqual(benchmark.percentile([0.0, 10.0], .5), 5.0)

    def test_quick_suite_has_verified_cases(self):
        result = benchmark.run(quick=True)
        self.assertTrue(result["benchmarks"])
        self.assertTrue(all(case["verified"] for case in result["benchmarks"]))
        self.assertTrue(all(case["tokens"] is None for case in result["benchmarks"]))
        process_cases = [case for case in result["benchmarks"] if case["name"].startswith("search_process_")]
        self.assertIn("python", [case["runtime"] for case in process_cases])
        self.assertIn("python", {case["runtime"] for case in process_cases})
        for case in process_cases:
            self.assertTrue(case["first_execution_verified"])
            self.assertGreater(case["volume_bytes"], 0)
            self.assertIsNone(case["cpu_seconds_per_call_median"])
        serialized = json.dumps(result)
        self.assertNotIn("E:\\", serialized)
        self.assertNotIn("C:\\", serialized)


if __name__ == "__main__":
    unittest.main()
